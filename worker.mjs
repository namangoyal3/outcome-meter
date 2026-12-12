/* Cloudflare Workers entry: the same routes and the same views as server.mjs, storage on D1.
   Fixture mode: the demo business is seeded into D1, so the public URL needs no key. */
import { buyerWalkthrough } from "./lib/buyer-walkthrough.mjs";
import * as views from "./lib/views.mjs";
import { MATRIX } from "./lib/matrix.mjs";
import { evaluate, RULE_ID, RULE_VERSION } from "./lib/rule.mjs";
import { HASHED_FIELDS, GENESIS, recordHash, eventHash } from "./lib/hash.mjs";
import { sha256Hex, hmacHex, ulid } from "./lib/wcrypto.mjs";
import { SANDBOX_MODE, sandboxConfig, sendTestOutcome, getTestPreview } from "./lib/stripe-worker.mjs";
import css from "./public/app.css";
import coverageJson from "./test/coverage.json";

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const html = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "referrer-policy": "same-origin" } });
const secretOf = (env) => env.SESSION_SECRET || "dev-only-secret-change-me-0123456789";
const nowIso = () => new Date().toISOString();
const nowSec = () => Math.floor(Date.now() / 1000);

async function evidenceToken(env, id, ttl = 30 * 24 * 3600) {
  const exp = nowSec() + ttl;
  return { t: await hmacHex(secretOf(env), `${id}.${exp}`), e: String(exp) };
}
async function checkToken(env, id, t, e) {
  if (!t || !e || Number(e) < nowSec()) return false;
  return t === (await hmacHex(secretOf(env), `${id}.${e}`));
}
const evidenceUrl = async (env, id) => { const k = await evidenceToken(env, id); return `/evidence/${encodeURIComponent(id)}?t=${k.t}&e=${k.e}`; };

const db = {
  async all(env, sql, ...args) { const r = await env.DB.prepare(sql).bind(...args).all(); return r.results || []; },
  async first(env, sql, ...args) { return (await env.DB.prepare(sql).bind(...args).first()) || null; },
  async run(env, sql, ...args) { return env.DB.prepare(sql).bind(...args).run(); },
};

const getRecord = (env, id) => db.first(env, "SELECT * FROM records WHERE id = ?", id);
const listRecords = (env, limit = 50) => db.all(env, "SELECT * FROM records ORDER BY rowid DESC LIMIT ?", limit);
const allRecords = (env) => db.all(env, "SELECT * FROM records ORDER BY rowid ASC");
const allEvents = (env) => db.all(env, "SELECT * FROM events ORDER BY rowid ASC");
const eventsForRecord = (env, id) => db.all(env, "SELECT * FROM events WHERE record_id = ? ORDER BY rowid ASC", id);
const unitAmount = (env) => Number(env.STRIPE_UNIT_AMOUNT || 7500);

async function appendRecord(env, fields) {
  const prev = await db.first(env, "SELECT hash FROM records ORDER BY rowid DESC LIMIT 1");
  const rec = { ...fields, prev_hash: prev ? prev.hash : GENESIS, created_at: nowIso() };
  rec.id = rec.id || "ev_" + ulid();
  rec.tool_calls = JSON.stringify(rec.tool_calls || []);
  rec.hash = await recordHash(rec);
  const cols = HASHED_FIELDS.concat(["hash"]);
  await db.run(env, `INSERT INTO records (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`, ...cols.map(c => rec[c] ?? null));
  return rec;
}

async function appendEvent(env, { record_id, type, payload = {}, actor = "system" }) {
  const prev = await db.first(env, "SELECT hash FROM events ORDER BY rowid DESC LIMIT 1");
  const ev = { id: "evt_" + ulid(), record_id, type, payload: JSON.stringify(payload), actor, prev_hash: prev ? prev.hash : GENESIS, created_at: nowIso() };
  ev.hash = await eventHash(ev);
  const cols = ["id","record_id","type","payload","actor","prev_hash","hash","created_at"];
  await db.run(env, `INSERT INTO events (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`, ...cols.map(c => ev[c]));
  return ev;
}

async function verifyChain(env) {
  const rows = await allRecords(env), evs = await allEvents(env);
  const walk = async (list, fn) => {
    let prev = GENESIS;
    for (let i = 0; i < list.length; i++) {
      if (list[i].prev_hash !== prev) return { intact: false, first_bad_index: i + 1, broken: `chain gap before record ${i + 1}` };
      if (await fn(list[i]) !== list[i].hash) return { intact: false, first_bad_index: i + 1, broken: `record ${i + 1} does not match its hash` };
      prev = list[i].hash;
    }
    return { intact: true, first_bad_index: null, broken: null };
  };
  const r = await walk(rows, recordHash), e = await walk(evs, eventHash);
  return { records: rows.length, events: evs.length, intact: r.intact && e.intact, first_bad_index: r.first_bad_index || e.first_bad_index, broken: r.broken || e.broken, checked_at: nowIso() };
}

async function auditScan(env) {
  const customer = env.STRIPE_CUSTOMER_ID || "cus_demo";
  const unit = unitAmount(env);
  const charges = await db.all(env, "SELECT identifier, value, ts FROM fx_meter_events WHERE customer = ? ORDER BY ts DESC", customer);
  const covered = [], uncovered = [];
  for (let i = 0; i < charges.length; i++) {
    const c = { id: charges[i].identifier, amount: charges[i].value * unit, created: charges[i].ts,
      gap: i % 7 === 3 ? "purged" : i % 5 === 2 ? "unlinked" : "no_record" };
    const rec = await getRecord(env, c.id);
    if (rec) covered.push({ ...c, record: { id: rec.id, hash: rec.hash, rule_version: rec.rule_version, url: await evidenceUrl(env, rec.id) } });
    else uncovered.push(c);
  }
  return { charges: charges.length, uncovered, covered, total_amount: charges.length * unit,
    uncovered_amount: uncovered.reduce((n, c) => n + c.amount, 0), currency: env.STRIPE_CURRENCY || "usd",
    source: "D1 fixture business", scanned_at: nowIso(), partial: false };
}

async function invoicePreview(env) {
  const customer = env.STRIPE_CUSTOMER_ID || "cus_demo";
  const evs = await db.all(env, "SELECT value, ts FROM fx_meter_events WHERE customer = ?", customer);
  const quantity = evs.reduce((n, e) => n + e.value, 0);
  const credits = (await db.first(env, "SELECT COALESCE(SUM(amount),0) AS s FROM fx_credits WHERE customer = ?", customer)).s;
  const unit = unitAmount(env), subtotal = quantity * unit;
  const lastTs = evs.reduce((m, e) => Math.max(m, e.ts), 0);
  return { currency: env.STRIPE_CURRENCY || "usd", quantity, unit_amount: unit, subtotal, credits,
    total: Math.max(0, subtotal - credits), settled: nowSec() - lastTs > 3, last_event_ts: lastTs,
    lines: quantity ? [{ description: "Resolutions", quantity, unit_amount: unit, amount: subtotal }] : [] };
}

const TICKETS = {
  "A-1042": { question: "Where is my refund for order 88213? It has been nine days.", answer: "Your refund was approved and issued on 3 December. It reaches the original card in five to seven business days, per kb-refunds-timing.", tool_calls: [{ name: "search_kb", args: { q: "refund timing" } }, { name: "close_ticket", args: { code: "resolved" } }], tokens_in: 812, tokens_out: 96 },
  "A-1043": { question: "My card was charged twice for the same order and I want a manager.", answer: "I understand this is frustrating. A duplicate charge needs a human to review the ledger, so I am passing this to the billing team now.", tool_calls: [{ name: "search_kb", args: { q: "duplicate charge" } }, { name: "escalate_to_human", args: { team: "billing" } }], tokens_in: 640, tokens_out: 74 },
  "A-1044": { question: "How do I change my delivery address?", answer: "Use the app.", tool_calls: [{ name: "close_ticket", args: { code: "answered" } }], tokens_in: 210, tokens_out: 8 },
  "A-1045": { question: "Can I get an invoice with my company GST number?", answer: "Yes. Add the GST number under Billing, then download the invoice from the same page; it regenerates within a minute, per kb-invoice-gst.", tool_calls: [{ name: "search_kb", args: { q: "gst invoice" } }, { name: "close_ticket", args: { code: "resolved" } }], tokens_in: 512, tokens_out: 61 },
};

const SANDBOX_TICKET = "A-1042";
const page = (title, body, active) => html(views.layout({ title, body, active }));

async function sandboxRoute(request, env, url) {
  const p = url.pathname;
  if (p === "/" || p === "/runs" || p === "/invoice" || p === "/stripe" || p === "/api/run") {
    const cfg = sandboxConfig(env);
    const customer = cfg.customer;
    const identifier = "ev_" + await sha256Hex(cfg.customer + "|" + cfg.subscription + "|" + SANDBOX_TICKET);
    if (p === "/api/run" && request.method === "POST") {
      const body = await request.formData();
      if (body.get("ticket_id") !== SANDBOX_TICKET || await sha256Hex(String(body.get("operator_token") || "")) !== await sha256Hex(cfg.token)) {
        return new Response("Test operator authorization required.", { status: 403 });
      }
      if (await getRecord(env, identifier)) return Response.redirect(url.origin + "/runs", 303);
      const t = TICKETS[SANDBOX_TICKET];
      const verdict = evaluate({ tool_calls: t.tool_calls, answer_text: t.answer });
      if (verdict.verdict !== "delivered") return new Response("The synthetic ticket did not satisfy the billing rule.", { status: 422 });
      // Persist the original timestamp before contacting Stripe. A retry uses identical
      // parameters, identifier and idempotency key, even if the first response was lost.
      await db.run(env, "INSERT OR IGNORE INTO stripe_test_runs (id, started_at) VALUES (?, ?)", identifier, nowSec());
      const pending = await db.first(env, "SELECT started_at, accepted_at FROM stripe_test_runs WHERE id = ?", identifier);
      if (pending.accepted_at == null) {
        if (nowSec() - pending.started_at >= 23 * 3600) {
          return new Response("Older unconfirmed test run: check the event identifier in Stripe before retrying.", { status: 409 });
        }
        await sendTestOutcome(env, identifier, pending.started_at);
        await db.run(env, "UPDATE stripe_test_runs SET accepted_at = ? WHERE id = ?", nowSec(), identifier);
      }
      if (await getRecord(env, identifier)) return Response.redirect(url.origin + "/runs", 303);
      try {
        await appendRecord(env, {
          id: identifier, tenant_id: "t_stripe_test", stripe_customer_id: customer, stripe_subscription_id: cfg.subscription,
          ticket_id: SANDBOX_TICKET, input_hash: await sha256Hex(t.question), input_excerpt: t.question.slice(0, 280),
          answer_hash: await sha256Hex(t.answer), answer_excerpt: t.answer.slice(0, 280), tool_calls: t.tool_calls,
          model: "synthetic demo input", tokens_in: t.tokens_in, tokens_out: t.tokens_out, cost_micros: 0, latency_ms: 0,
          rule_id: RULE_ID, rule_version: RULE_VERSION, verdict: verdict.verdict, verdict_reason: verdict.reason,
          counterfactual: verdict.counterfactual, decided_at: nowIso(), delivered_at: pending.started_at,
          price_unit_amount: cfg.amount, currency: env.STRIPE_CURRENCY || "usd", charge_micros: cfg.amount, meter_event_id: identifier,
        });
      } catch (error) {
        if (!(await getRecord(env, identifier))) throw error;
      }
      return Response.redirect(url.origin + "/runs", 303);
    }
    if (request.method !== "GET") return new Response("Method not allowed.", { status: 405 });
    if (p === "/api/run") return new Response("Method not allowed.", { status: 405 });
    if (p === "/invoice") {
      const result = await getTestPreview(env);
      const money = n => new Intl.NumberFormat("en", { style: "currency", currency: result.currency.toUpperCase() }).format(n / 100);
      return page("Stripe invoice preview", `<h1>Stripe test-mode invoice preview</h1><p>Stripe returned ${result.quantity} outcome units for the configured price.</p><p>Usage: ${money(result.amount)}. Invoice total: ${money(result.total)}.</p><p>Preview only. No payment was made. New usage can take several minutes to appear.</p><p><a href="/stripe">See app-generated meter receipt</a></p>`, "/invoice");
    }
    const run = await db.first(env, "SELECT started_at, accepted_at FROM stripe_test_runs WHERE id = ?", identifier);
    const record = await getRecord(env, identifier);
    const evidence = record ? ` <a href="${await evidenceUrl(env, identifier)}">Open the matching evidence record</a>.` : "";
    const receipt = run?.accepted_at == null ? "<p>No app-generated meter receipt yet.</p>" : `<p>Stripe accepted one unit. Event identifier: <code>${identifier}</code>.${evidence}</p>`;
    if (p === "/stripe") return page("Stripe test-mode receipt", `<h1>Stripe test-mode receipt</h1>${receipt}<p><a href="/invoice">Read the preview from Stripe</a></p>`, "/stripe");
    return page("Run one test outcome", `<h1>Stripe test-mode demo</h1><p>Runs one synthetic closed support ticket, then sends one real test-mode usage unit. No live payments.</p>${receipt}
    <form method="post" action="/api/run"><input type="hidden" name="ticket_id" value="A-1042"><label>Operator passcode <input required type="password" name="operator_token" autocomplete="off"></label> <button type="submit">Run one test ticket</button></form>
    <p><a href="/stripe">Stripe receipt</a> · <a href="/invoice">Stripe invoice preview</a></p>`, "/runs");
  }
  if (p === "/app.css" || p === "/favicon.ico" || p === "/verify" || p === "/api/verify" || p.startsWith("/evidence/")) return null;
  return new Response("This route is fixture-only and disabled in the Stripe test Worker.", { status: 404 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    const walkthrough = buyerWalkthrough(p, request.method);
    if (walkthrough) return new Response(walkthrough.body, { status: walkthrough.status, headers: walkthrough.headers });
    const mode = env.STRIPE_MODE || "fixture";
    const form = async () => Object.fromEntries(await request.formData());
    try {
      if (mode !== "fixture" && mode !== SANDBOX_MODE) return new Response("Unknown Stripe mode; fixture fallback disabled.", { status: 503 });
      if (mode === SANDBOX_MODE) {
        const response = await sandboxRoute(request, env, url);
        if (response) return response;
      }
      if (p === "/favicon.ico") return new Response(null, { status: 204 });
      if (p === "/app.css") return new Response(css, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=300" } });

      if (p === "/") {
        const scan = await auditScan(env);
        return html(views.auditPage({ scan, uncovered: scan.uncovered, covered: scan.covered, session: { key: await hmacHex(secretOf(env), "run") } }));
      }

      if (p === "/runs") return html(views.runsPage({ records: await listRecords(env, 50), session: { key: await hmacHex(secretOf(env), "run") } }));

      if (p === "/invoice") {
        const preview = await invoicePreview(env);
        const withUrls = [];
        for (const r of await listRecords(env, 200)) withUrls.push({ ...r, evidenceUrl: await evidenceUrl(env, r.id) });
        return html(views.invoicePage({ preview, records: withUrls }));
      }

      if (p.startsWith("/evidence/")) {
        const id = decodeURIComponent(p.slice("/evidence/".length));
        const rec = await getRecord(env, id);
        if (!rec || !(await checkToken(env, id, url.searchParams.get("t"), url.searchParams.get("e")))) {
          return html(views.notFound("This link is not valid or has expired. Ask the merchant to issue a new one."), 404);
        }
        await appendEvent(env, { record_id: id, type: "viewed", actor: "customer", payload: { via: "signed link" } });
        return html(views.evidencePage({ record: rec, events: await eventsForRecord(env, id), tokenUrl: "" }));
      }

      if (p.startsWith("/dispute/")) {
        const id = decodeURIComponent(p.slice("/dispute/".length));
        const rec = await getRecord(env, id);
        if (!rec) return html(views.notFound("No such record."), 404);
        return html(views.disputePage({ record: rec, events: await eventsForRecord(env, id) }));
      }

      if (p === "/verify") {
        const result = await verifyChain(env);
        const all = await allRecords(env);
        const tail = all.slice(-14);
        return html(views.verifyPage({ result, records: tail.map((r, i) => ({ hash: r.hash, chain_index: all.length - tail.length + i + 1 })) }));
      }

      if (p === "/matrix") {
        const coverage = coverageJson || {};
        return html(views.matrixPage({ rows: MATRIX.map(r => ({ ...r, status: r.status === "blocked" ? "blocked" : (coverage[r.test] === "pass" ? "proven" : "specified") })) }));
      }

      if (p === "/audit/connect") return html(views.auditConnectPage({ mode }));

      if (p === "/admin") {
        const scan = await auditScan(env);
        const filters = {
          verdict: url.searchParams.get("verdict") || "", rule: url.searchParams.get("rule") || "",
          customer: url.searchParams.get("customer") || "", from: url.searchParams.get("from") || "", to: url.searchParams.get("to") || "",
        };
        const where = [], args = [];
        if (filters.verdict) { where.push("verdict = ?"); args.push(filters.verdict); }
        if (filters.rule) { where.push("rule_version = ?"); args.push(Number(filters.rule)); }
        if (filters.customer) { where.push("stripe_customer_id LIKE ?"); args.push("%" + filters.customer + "%"); }
        if (filters.from) { where.push("substr(created_at,1,10) >= ?"); args.push(filters.from); }
        if (filters.to) { where.push("substr(created_at,1,10) <= ?"); args.push(filters.to); }
        const clause = where.length ? " WHERE " + where.join(" AND ") : "";
        const rows = [];
        for (const r of await db.all(env, "SELECT * FROM records" + clause + " ORDER BY rowid DESC LIMIT 15", ...args)) rows.push({ ...r, evidenceUrl: await evidenceUrl(env, r.id) });
        const total = (await db.first(env, "SELECT COUNT(*) AS n FROM records" + clause, ...args)).n;

        const disputes = (await db.all(env, "SELECT * FROM fx_disputes ORDER BY created DESC")).map(d => {
          let fields = {};
          try { fields = JSON.parse(d.evidence || "{}"); } catch { fields = {}; }
          const keys = ["record_hash", "ticket_id", "rule", "counterfactual", "evidence_url"];
          const filled = keys.filter(k => fields[k]).length;
          return { ...d, due_in_days: d.due_by ? Math.ceil((d.due_by - nowSec()) / 86400) : null, packet: Math.round(filled / keys.length * 100), fields_filled: filled, fields_total: keys.length };
        });
        const chain = await verifyChain(env);
        const recordsToday = (await db.first(env, "SELECT COUNT(*) AS n FROM records WHERE substr(created_at,1,10) = ?", nowIso().slice(0, 10))).n;
        const snapshot = { chain, records_today: recordsToday, disputes, open_disputes: disputes.filter(d => d.status === "needs_response" || d.status === "under_review").length };

        const all = await allRecords(env);
        let flips = 0, evaluated = 0, skipped = 0;
        for (const r of all) {
          let calls = [];
          try { calls = JSON.parse(r.tool_calls || "[]"); } catch { calls = []; }
          const answer = String(r.answer_excerpt || "");
          if (!answer) { skipped++; continue; }
          const v = evaluate({ tool_calls: calls, answer_text: answer });
          evaluated++;
          if (v.verdict !== r.verdict) flips++;
        }
        const live = all.filter(r => r.rule_id === RULE_ID && r.rule_version === RULE_VERSION);
        const rule = { id: RULE_ID, version: RULE_VERSION, since: live.length ? live[0].created_at : null, records_at_version: live.length, evaluated, flips, skipped, flipRows: [], basis: "stored tool calls and answer excerpts" };
        const log = await db.all(env, `SELECT created_at, kind, ref, action, actor FROM (
            SELECT created_at, 'record' AS kind, id AS ref, 'record written' AS action, 'system' AS actor FROM records
            UNION ALL SELECT created_at, 'event' AS kind, record_id AS ref, type AS action, actor FROM events
          ) ORDER BY created_at DESC LIMIT 30`);
        const coverage = { covered: scan.charges - scan.uncovered.length, total: scan.charges, uncovered_amount: scan.uncovered_amount, total_amount: scan.total_amount, currency: scan.currency };
        return html(views.adminPage({ snap: snapshot, coverage, filters, records: { rows, total, filtered: where.length > 0 }, rule, log, mode }));
      }

      if (p === "/stripe") {
        const calls = await db.all(env, "SELECT * FROM fx_api_calls ORDER BY created DESC LIMIT 300");
        const errors = calls.filter(c => c.status >= 400);
        const byClass = {};
        for (const e of errors) byClass[e.error_class || "unknown"] = (byClass[e.error_class || "unknown"] || 0) + 1;
        const view = {
          meter: {
            rows: await db.all(env, `SELECT m.identifier, m.event_id, m.value, m.ts, r.id AS record_id FROM fx_meter_events m LEFT JOIN records r ON r.id = m.identifier ORDER BY m.ts DESC LIMIT 40`),
            total: (await db.first(env, "SELECT COUNT(*) AS n FROM fx_meter_events")).n,
            failed: (await db.first(env, "SELECT COUNT(*) AS n FROM fx_api_calls WHERE path LIKE '%meter_event%' AND status >= 400")).n,
            retried: (await db.first(env, "SELECT COALESCE(SUM(attempts - 1), 0) AS n FROM fx_api_calls WHERE path LIKE '%meter_event%'")).n,
          },
          invoice: {
            previews: (await db.first(env, "SELECT COUNT(*) AS n FROM fx_api_calls WHERE path LIKE '%invoice%'")).n,
            credits: await db.all(env, "SELECT * FROM fx_credits ORDER BY created DESC LIMIT 20"),
            credit_total: (await db.first(env, "SELECT COALESCE(SUM(amount),0) AS n FROM fx_credits")).n,
          },
          webhooks: {
            rows: await db.all(env, "SELECT * FROM fx_webhooks ORDER BY created DESC LIMIT 40"),
            stats: await db.first(env, `SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END),0) AS verified, COALESCE(SUM(CASE WHEN verified = 0 THEN 1 ELSE 0 END),0) AS failed, COALESCE(SUM(attempts - 1),0) AS retries, COALESCE(SUM(dedupe_hits),0) AS dedupe FROM fx_webhooks`),
          },
          health: { calls: calls.length, errors: errors.length, byClass, last: errors[0] || null, lastMinute: calls.filter(c => c.created >= nowSec() - 60).length, limit: 25 },
        };
        return html(views.stripePage({ view, mode }));
      }

      if (p === "/api/run" && request.method === "POST") {
        const body = await form();
        if (env.DEMO_RUN_KEY) {
          if (body.key !== (await hmacHex(secretOf(env), "run"))) return new Response("Unauthorized: missing or stale session key", { status: 401 });
        }
        const ticket = body.ticket_id || "A-1042";
        if (await db.first(env, "SELECT * FROM idempotency WHERE key = ?", "run:" + ticket)) return Response.redirect(url.origin + "/runs", 303);
        const t = TICKETS[ticket] || TICKETS["A-1042"];
        const verdict = evaluate({ tool_calls: t.tool_calls, answer_text: t.answer });
        const customer = env.STRIPE_CUSTOMER_ID || "cus_demo";
        const unit = unitAmount(env), id = "ev_" + ulid(), meterId = "mbev_" + ulid();
        if (verdict.verdict === "delivered") {
          await db.run(env, "INSERT INTO fx_meter_events (identifier, customer, value, ts, event_id) VALUES (?,?,?,?,?)", id, customer, 1, nowSec(), meterId);
          await db.run(env, "INSERT INTO fx_api_calls (method, path, status, ms, attempts, error_class, created) VALUES (?,?,?,?,?,?,?)", "POST", "/v1/billing/meter_events", 200, 11, 1, null, nowSec());
        }
        await appendRecord(env, {
          id, tenant_id: "t_demo", stripe_customer_id: customer, stripe_subscription_id: env.STRIPE_SUBSCRIPTION_ID || null,
          ticket_id: ticket, input_hash: await sha256Hex(t.question), input_excerpt: t.question.slice(0, 280),
          answer_hash: await sha256Hex(t.answer), answer_excerpt: t.answer.slice(0, 280),
          tool_calls: t.tool_calls, model: "gpt-6-luna", tokens_in: t.tokens_in, tokens_out: t.tokens_out,
          cost_micros: Math.round(t.tokens_in * 20 + t.tokens_out * 120), latency_ms: 1800,
          rule_id: RULE_ID, rule_version: RULE_VERSION, verdict: verdict.verdict, verdict_reason: verdict.reason,
          counterfactual: verdict.counterfactual, decided_at: nowIso(), delivered_at: nowSec(),
          price_unit_amount: unit, currency: env.STRIPE_CURRENCY || "usd",
          charge_micros: verdict.verdict === "delivered" ? unit : 0, meter_event_id: verdict.verdict === "delivered" ? meterId : null,
        });
        await db.run(env, "INSERT INTO idempotency (key, record_id, created_at) VALUES (?,?,?)", "run:" + ticket, id, nowIso());
        return Response.redirect(url.origin + "/runs", 303);
      }

      if (p === "/api/dispute" && request.method === "POST") {
        const body = await form();
        const rec = await getRecord(env, body.record_id);
        if (!rec) return new Response("No such record", { status: 404 });
        if ((await eventsForRecord(env, rec.id)).some(x => x.type === "credited")) return Response.redirect(url.origin + "/dispute/" + encodeURIComponent(rec.id), 303);
        if (body.action === "credit") {
          const cn = "cn_" + ulid();
          await db.run(env, "INSERT INTO fx_credits (id, customer, amount, note, created) VALUES (?,?,?,?,?)", cn, rec.stripe_customer_id, rec.charge_micros, "Disputed resolution credited", nowSec());
          await db.run(env, "INSERT INTO fx_api_calls (method, path, status, ms, attempts, error_class, created) VALUES (?,?,?,?,?,?,?)", "POST", "/v1/credit_notes", 200, 38, 1, null, nowSec());
          await appendEvent(env, { record_id: rec.id, type: "credited", actor: "merchant", payload: { credit_note_id: cn, amount_micros: rec.charge_micros } });
        } else {
          await appendEvent(env, { record_id: rec.id, type: "upheld", actor: "merchant", payload: {} });
        }
        return Response.redirect(url.origin + "/dispute/" + encodeURIComponent(rec.id), 303);
      }

      if (p === "/api/verify") return json(await verifyChain(env));
      return html(views.notFound("No such page."), 404);
    } catch (err) {
      return html(views.notFound("Something failed: " + err.message), 500);
    }
  },
};
