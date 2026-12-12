import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { openDb, getConfig, setConfig, getRecord, listRecords, allRecords, eventsForRecord, countRecords, findIdempotency } from "./lib/db.mjs";
import { appendRecord, appendEvent, verifyChain } from "./lib/chain.mjs";
import { evaluate, RULE_ID, RULE_VERSION } from "./lib/rule.mjs";
import { getStripe } from "./lib/stripe.mjs";
import { ulid, sha256, safeEqual, excerpt } from "./lib/util.mjs";
import { makeEvidenceToken, checkEvidenceToken } from "./lib/token.mjs";
import { buyerWalkthrough } from "./lib/buyer-walkthrough.mjs";
import * as views from "./lib/views.mjs";
import { MATRIX } from "./lib/matrix.mjs";
import { teamSnapshot, queryRecords, ruleInfo, auditLog, stripeView } from "./lib/admin.mjs";
import { classifyKey, probeReadOnly } from "./lib/keys.mjs";
import { withRetry } from "./lib/retry.mjs";
import { collectPages } from "./lib/paginate.mjs";

const PORT = Number(process.env.PORT || 3000);
const SECRET = process.env.SESSION_SECRET || "dev-only-secret-change-me-0123456789";
const db = openDb();
const stripe = getStripe(db);
const sessions = new Map();
const keyStore = new Map(); // session id -> { key, expires }; never logged, never persisted
const RUN_CAP = 25;

const TICKETS = {
  "A-1042": { question: "Where is my refund for order 88213? It has been nine days.", answer: "Your refund was approved and issued on 3 December. It reaches the original card in five to seven business days. Refunds are processed once the warehouse confirms receipt, per kb-refunds-timing.", tool_calls: [{ name: "search_kb", args: { q: "refund timing" } }, { name: "close_ticket", args: { code: "resolved" } }], tokens_in: 812, tokens_out: 96 },
  "A-1043": { question: "My card was charged twice for the same order and I want a manager.", answer: "I understand this is frustrating. A duplicate charge needs a human to review the ledger, so I am passing this to the billing team now.", tool_calls: [{ name: "search_kb", args: { q: "duplicate charge" } }, { name: "escalate_to_human", args: { team: "billing" } }], tokens_in: 640, tokens_out: 74 },
  "A-1044": { question: "How do I change my delivery address?", answer: "Use the app.", tool_calls: [{ name: "close_ticket", args: { code: "answered" } }], tokens_in: 210, tokens_out: 8 },
  "A-1045": { question: "Can I get an invoice with my company GST number?", answer: "Yes. Add the GST number under Billing, then download the invoice from the same page; it regenerates within a minute, per kb-invoice-gst.", tool_calls: [{ name: "search_kb", args: { q: "gst invoice" } }, { name: "close_ticket", args: { code: "resolved" } }], tokens_in: 512, tokens_out: 61 },
};

function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || "").split(";").map(s => s.trim().split("=")).filter(p => p.length === 2));
}
function session(req, res) {
  const sid = parseCookies(req).om_sid;
  if (sid && sessions.has(sid)) return sessions.get(sid);
  const id = crypto.randomBytes(32).toString("hex");
  const s = { id, key: ulid(), runs: 0, created: Date.now(), seen: Date.now() };
  sessions.set(id, s);
  res.setHeader("Set-Cookie", `om_sid=${id}; Path=/; HttpOnly; SameSite=Lax`);
  return s;
}
function send(res, status, body, type = "text/html; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" });
  res.end(body);
}
function redirect(res, to) { res.writeHead(303, { Location: to }); res.end(); }
function readBody(req) {
  return new Promise((resolve) => {
    let b = ""; req.on("data", c => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on("end", () => resolve(b));
  });
}
function formToObj(s) { return Object.fromEntries(new URLSearchParams(s)); }
function auditScan() {
  const customer = process.env.STRIPE_CUSTOMER_ID || getConfig(db, "stripe_customer_id", "cus_demo");
  return stripe.listCharges({ customer }).then(charges => {
    const uncovered = charges.filter(c => !getRecord(db, c.id));
    const covered = charges.filter(c => getRecord(db, c.id)).map(c => {
      const rec = getRecord(db, c.id);
      const tok = makeEvidenceToken(rec.id);
      return { ...c, record: { id: rec.id, hash: rec.hash, rule_version: rec.rule_version, url: `/evidence/${encodeURIComponent(rec.id)}?t=${tok.t}&e=${tok.e}` } };
    });
    const total = charges.reduce((n, c) => n + c.amount, 0);
    const uncoveredAmount = uncovered.reduce((n, c) => n + c.amount, 0);
    return { charges: charges.length, uncovered, covered, total_amount: total, uncovered_amount: uncoveredAmount, currency: process.env.STRIPE_CURRENCY || "usd", source: stripe.mode === "live" ? "Stripe live sandbox scan" : "local fixture business", scanned_at: new Date().toISOString(), partial: false };
  });
}

async function auditWithKey(key, { maxInvoices = 20 } = {}) {
  const headers = { Authorization: "Bearer " + key };
  const get = async (url) => {
    const r = await withRetry(async () => {
      const res = await fetch(url, { headers });
      if (!res.ok) { const err = new Error("Stripe " + res.status); err.status = res.status; throw err; }
      return res.json();
    });
    if (!r.ok) throw r.error;
    return r.value;
  };
  const invoices = await collectPages(async (after) => {
    const u = new URL("https://api.stripe.com/v1/invoices");
    u.searchParams.set("limit", "100");
    if (after) u.searchParams.set("starting_after", after);
    return get(u.toString());
  });
  const sample = invoices.data.slice(0, maxInvoices);
  const charges = [];
  for (const inv of sample) {
    const lines = await get(`https://api.stripe.com/v1/invoices/${inv.id}/lines?limit=100`);
    for (const l of lines.data || []) {
      if (l.price?.recurring?.usage_type === "metered") {
        charges.push({ id: l.metadata?.record_id || l.id, amount: l.amount || 0, created: l.period?.start || inv.created });
      }
    }
  }
  const uncovered = charges.filter(c => !getRecord(db, c.id));
  const covered = charges.filter(c => getRecord(db, c.id)).map(c => {
    const rec = getRecord(db, c.id);
    const tok = makeEvidenceToken(rec.id);
    return { ...c, record: { id: rec.id, hash: rec.hash, rule_version: rec.rule_version, url: `/evidence/${encodeURIComponent(rec.id)}?t=${tok.t}&e=${tok.e}` } };
  });
  return {
    charges: charges.length,
    uncovered,
    covered,
    total_amount: charges.reduce((n, c) => n + c.amount, 0),
    uncovered_amount: uncovered.reduce((n, c) => n + c.amount, 0),
    currency: "usd",
    source: `Stripe live sandbox scan, ${sample.length} of ${invoices.data.length} invoices`,
    scanned_at: new Date().toISOString(),
    partial: !invoices.complete || invoices.data.length > sample.length,
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  const walkthrough = buyerWalkthrough(p, req.method);
  if (walkthrough) { res.writeHead(walkthrough.status, walkthrough.headers); return res.end(walkthrough.body); }
  try {
    if (p === "/favicon.ico") return send(res, 204, "");

    if (req.method === "GET" && p === "/app.css") {
      const css = fs.readFileSync(path.join(process.cwd(), "public", "app.css"), "utf8");
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" });
      return res.end(css);
    }

    if (req.method === "GET" && p === "/") {
      const s = session(req, res);
      const scan = await auditScan();
      return send(res, 200, views.auditPage({ scan, uncovered: scan.uncovered, covered: scan.covered || [], session: s }));
    }

    if (req.method === "GET" && p === "/runs") {
      const s = session(req, res);
      return send(res, 200, views.runsPage({ records: listRecords(db, 50), session: s }));
    }

    if (req.method === "GET" && p === "/invoice") {
      const customer = process.env.STRIPE_CUSTOMER_ID || getConfig(db, "stripe_customer_id", "cus_demo");
      const preview = await stripe.preview({ customer });
      const recs = listRecords(db, 200).map(r => {
        const tok = makeEvidenceToken(r.id);
        return { ...r, evidenceUrl: `/evidence/${encodeURIComponent(r.id)}?t=${tok.t}&e=${tok.e}` };
      });
      return send(res, 200, views.invoicePage({ preview, records: recs, mode: process.env.STRIPE_MODE }));
    }

    if (req.method === "GET" && p.startsWith("/evidence/")) {
      const id = decodeURIComponent(p.slice("/evidence/".length));
      const t = url.searchParams.get("t"), e = url.searchParams.get("e");
      const rec = getRecord(db, id);
      if (!rec || !checkEvidenceToken(id, t, e)) {
        return send(res, 404, views.notFound("This link is not valid or has expired. Ask the merchant to issue a new one."));
      }
      appendEvent(db, { record_id: id, type: "viewed", actor: "customer", payload: { via: "signed link" } });
      return send(res, 200, views.evidencePage({ record: rec, events: eventsForRecord(db, id), tokenUrl: "" }));
    }

    if (req.method === "GET" && p.startsWith("/dispute/")) {
      const id = decodeURIComponent(p.slice("/dispute/".length));
      const rec = getRecord(db, id);
      if (!rec) return send(res, 404, views.notFound("No such record."));
      return send(res, 200, views.disputePage({ record: rec, events: eventsForRecord(db, id) }));
    }

    if (req.method === "GET" && p === "/verify") {
      const all = allRecords(db);
      const tail = all.slice(-14);
      const blocks = tail.map((r, i) => ({ hash: r.hash, chain_index: all.length - tail.length + i + 1 }));
      return send(res, 200, views.verifyPage({ result: verifyChain(db), records: blocks }));
    }
    if (req.method === "GET" && p === "/api/verify") return send(res, 200, JSON.stringify(verifyChain(db)), "application/json");

    if (req.method === "GET" && p === "/matrix") {
      let coverage = {};
      try { coverage = JSON.parse(fs.readFileSync(path.join(process.cwd(), "test", "coverage.json"), "utf8")); } catch {}
      const rows = MATRIX.map(r => ({ ...r, status: r.status === "blocked" ? "blocked" : (coverage[r.test] === "pass" ? "proven" : "specified") }));
      return send(res, 200, views.matrixPage({ rows }));
    }

    if (req.method === "GET" && p === "/admin") {
      const scan = await auditScan();
      const filters = {
        verdict: url.searchParams.get("verdict") || "",
        rule: url.searchParams.get("rule") || "",
        customer: url.searchParams.get("customer") || "",
        from: url.searchParams.get("from") || "",
        to: url.searchParams.get("to") || "",
      };
      const found = queryRecords(db, { ...filters, limit: 15 });
      const rows = found.rows.map(r => {
        const tok = makeEvidenceToken(r.id);
        return { ...r, evidenceUrl: `/evidence/${encodeURIComponent(r.id)}?t=${tok.t}&e=${tok.e}` };
      });
      const coverage = {
        covered: scan.charges - scan.uncovered.length, total: scan.charges,
        uncovered_amount: scan.uncovered_amount, total_amount: scan.total_amount, currency: scan.currency,
      };
      return send(res, 200, views.adminPage({
        snap: teamSnapshot(db), coverage, filters,
        records: { rows, total: found.total, filtered: found.filtered },
        rule: ruleInfo(db), log: auditLog(db, 30), mode: stripe.mode,
      }));
    }

    if (req.method === "GET" && p === "/stripe") {
      return send(res, 200, views.stripePage({ view: stripeView(db), mode: stripe.mode }));
    }

    if (req.method === "GET" && p === "/audit/connect") {
      const s = session(req, res);
      return send(res, 200, views.auditConnectPage({ mode: stripe.mode }));
    }

    if (req.method === "POST" && p === "/api/audit") {
      const s = session(req, res);
      const body = formToObj(await readBody(req));
      const verdict = classifyKey(body.key);
      if (!verdict.ok) return send(res, 400, views.auditConnectPage({ mode: stripe.mode, error: verdict.message }));
      if (stripe.mode === "fixture") {
        return send(res, 200, views.auditConnectPage({ mode: "fixture", warning: "That key looks valid, but this instance is in fixture mode. Set STRIPE_MODE=live to scan a real sandbox account." }));
      }
      const probe = await probeReadOnly(body.key);
      if (!probe.readOnly) {
        return send(res, 400, views.auditConnectPage({ mode: stripe.mode, error: probe.reason || "This key can write. Use a restricted read-only key.", warning: verdict.warning || "" }));
      }
      keyStore.set(s.id, { key: body.key, expires: Date.now() + 30 * 60 * 1000 });
      const scan = await auditWithKey(body.key);
      return send(res, 200, views.auditPage({ scan, uncovered: scan.uncovered, covered: scan.covered || [], session: s }));
    }

    if (req.method === "POST" && p === "/api/run") {
      const s = session(req, res);
      const body = formToObj(await readBody(req));
      if (!body.key || !safeEqual(body.key, s.key)) return send(res, 401, "Unauthorized: missing or stale session key", "text/plain");
      if (s.runs >= RUN_CAP) return send(res, 429, "This session has run 25 tickets, which is the demo limit.", "text/plain");
      const existing = findIdempotency(db, body.key + ":" + body.ticket_id);
      if (existing) return redirect(res, "/runs");
      const t = TICKETS[body.ticket_id] || TICKETS["A-1042"];
      const id = "ev_" + ulid();
      const verdict = evaluate({ tool_calls: t.tool_calls, answer_text: t.answer });
      const customer = process.env.STRIPE_CUSTOMER_ID || getConfig(db, "stripe_customer_id", "cus_demo");
      const unitAmount = Number(process.env.STRIPE_UNIT_AMOUNT || getConfig(db, "unit_amount", "7500"));
      const currency = process.env.STRIPE_CURRENCY || "usd";
      let meterEventId = null;
      if (verdict.verdict === "delivered") {
        const ev = await stripe.meterEvent({ identifier: id, customer, value: 1, timestamp: Math.floor(Date.now() / 1000) });
        meterEventId = ev.id;
      }
      appendRecord(db, {
        id, tenant_id: "t_demo", stripe_customer_id: customer, stripe_subscription_id: process.env.STRIPE_SUBSCRIPTION_ID || null,
        ticket_id: body.ticket_id || "A-1042", input_hash: sha256(t.question), input_excerpt: excerpt(t.question),
        answer_hash: sha256(t.answer), answer_excerpt: excerpt(t.answer), tool_calls: t.tool_calls,
        model: "gpt-6-luna", tokens_in: t.tokens_in, tokens_out: t.tokens_out,
        cost_micros: Math.round(t.tokens_in * 20 + t.tokens_out * 120), latency_ms: 1800,
        rule_id: RULE_ID, rule_version: RULE_VERSION, verdict: verdict.verdict, verdict_reason: verdict.reason,
        counterfactual: verdict.counterfactual, decided_at: new Date().toISOString(), delivered_at: Math.floor(Date.now() / 1000),
        price_unit_amount: unitAmount, currency, charge_micros: verdict.verdict === "delivered" ? unitAmount : 0,
        meter_event_id: meterEventId,
      });
      db.prepare("INSERT INTO idempotency (key, record_id, created_at) VALUES (?,?,?)").run(body.key + ":" + body.ticket_id, id, new Date().toISOString());
      s.runs += 1;
      return redirect(res, "/runs");
    }

    if (req.method === "POST" && p === "/api/dispute") {
      const s = session(req, res);
      const body = formToObj(await readBody(req));
      if (!s) return send(res, 401, "Unauthorized", "text/plain");
      const rec = getRecord(db, body.record_id);
      if (!rec) return send(res, 404, "No such record", "text/plain");
      const events = eventsForRecord(db, rec.id);
      if (events.some(x => x.type === "credited")) return redirect(res, "/dispute/" + encodeURIComponent(rec.id));
      if (body.action === "credit") {
        const cn = await stripe.creditNote({ customer: rec.stripe_customer_id, amount: rec.charge_micros, description: "Disputed resolution credited" });
        appendEvent(db, { record_id: rec.id, type: "credited", actor: "merchant", payload: { credit_note_id: cn.id, amount_micros: rec.charge_micros } });
      } else {
        appendEvent(db, { record_id: rec.id, type: "upheld", actor: "merchant", payload: {} });
      }
      return redirect(res, "/dispute/" + encodeURIComponent(rec.id));
    }

    if (req.method === "GET" && p === "/api/evidence-link") {
      const id = url.searchParams.get("id");
      const rec = getRecord(db, id);
      if (!rec) return send(res, 404, "{}", "application/json");
      const tok = makeEvidenceToken(id);
      return send(res, 200, JSON.stringify({ url: `/evidence/${encodeURIComponent(id)}?t=${tok.t}&e=${tok.e}` }), "application/json");
    }

    if (req.method === "POST" && p === "/api/webhook") {
      const raw = await readBody(req);
      const sig = req.headers["stripe-signature"];
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!secret) return send(res, 400, "webhook secret not configured", "text/plain");
      if (!sig) return send(res, 400, "missing signature", "text/plain");
      const ok = (() => {
        try {
          const parts = Object.fromEntries(String(sig).split(",").map(x => x.split("=")));
          const expected = crypto.createHmac("sha256", secret).update(`${parts.t}.${raw}`).digest("hex");
          return safeEqual(expected, parts.v1);
        } catch { return false; }
      })();
      if (!ok) return send(res, 400, "invalid signature", "text/plain");
      return send(res, 200, "{}", "application/json");
    }

    return send(res, 404, views.notFound("No such page."));
  } catch (err) {
    console.error("request failed", p, err.message);
    const msg = /rate|429/i.test(err.message) ? "Stripe is rate limiting us. Retrying in a moment; nothing is lost." : "Something failed: " + err.message;
    return send(res, 500, views.notFound(msg));
  }
});

if (!getConfig(db, "stripe_customer_id")) setConfig(db, "stripe_customer_id", "cus_demo");
server.listen(PORT, () => {
  console.log(`outcome-meter on http://localhost:${PORT}  (stripe mode: ${stripe.mode}, records: ${countRecords(db)})`);
});
