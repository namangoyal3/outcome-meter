import { ulid } from "./util.mjs";
import { getConfig, logApiCall } from "./db.mjs";

const cfg = (db, k, d) => process.env[k] || getConfig(db, k.toLowerCase(), d);
const unit = (db) => Number(cfg(db, "STRIPE_UNIT_AMOUNT", 7500));
const currency = (db) => String(cfg(db, "STRIPE_CURRENCY", "usd"));

/* ---------------- fixture adapter: the whole loop, no key ---------------- */
function fixture(db) {
  const now = () => Math.floor(Date.now() / 1000);
  return {
    mode: "fixture",
    async ping() { return { ok: true, mode: "fixture" }; },
    async meterEvent({ identifier, customer, value, timestamp }) {
      const existing = db.prepare("SELECT * FROM fx_meter_events WHERE identifier = ?").get(identifier);
      if (existing) return { id: existing.event_id, duplicate: true };
      const id = "mbev_" + ulid();
      db.prepare("INSERT INTO fx_meter_events (identifier, customer, value, ts, event_id) VALUES (?,?,?,?,?)")
        .run(identifier, customer, value, timestamp || now(), id);
      logApiCall(db, { path: "/v1/billing/meter_events", status: 200, ms: 11 });
      return { id, duplicate: false };
    },
    async preview({ customer }) {
      const events = db.prepare("SELECT * FROM fx_meter_events WHERE customer = ?").all(customer);
      const quantity = events.reduce((n, e) => n + e.value, 0);
      const credits = db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM fx_credits WHERE customer = ?").get(customer).s;
      const subtotal = quantity * unit(db);
      const total = Math.max(0, subtotal - credits);
      const lastTs = events.reduce((m, e) => Math.max(m, e.ts), 0);
      logApiCall(db, { method: "GET", path: "/v1/invoices/preview", status: 200, ms: 24 });
      return {
        currency: currency(db), quantity, unit_amount: unit(db), subtotal, credits, total,
        lines: quantity ? [{ description: "Resolutions", quantity, unit_amount: unit(db), amount: subtotal }] : [],
        last_event_ts: lastTs, settled: now() - lastTs > 3,
      };
    },
    async creditNote({ customer, amount, description }) {
      const id = "cn_" + ulid();
      db.prepare("INSERT INTO fx_credits (id, customer, amount, note, created) VALUES (?,?,?,?,?)")
        .run(id, customer, amount, description, now());
      logApiCall(db, { path: "/v1/credit_notes", status: 200, ms: 38 });
      return { id, amount };
    },
    async createDispute({ customer, amount }) {
      const id = "dp_" + ulid();
      db.prepare("INSERT INTO fx_disputes (id, customer, amount, status, has_evidence, created) VALUES (?,?,?,?,0,?)")
        .run(id, customer, amount, "needs_response", now());
      return { id, status: "needs_response", has_evidence: false };
    },
    async submitEvidence({ dispute_id, evidence }) {
      const row = db.prepare("SELECT * FROM fx_disputes WHERE id = ?").get(dispute_id);
      if (!row) throw new Error("dispute not found");
      db.prepare("UPDATE fx_disputes SET status = ?, has_evidence = 1, evidence = ? WHERE id = ?")
        .run("under_review", JSON.stringify(evidence), dispute_id);
      logApiCall(db, { path: "/v1/disputes/" + dispute_id + "/evidence", status: 200, ms: 52 });
      return { id: dispute_id, status: "under_review", has_evidence: true };
    },
    async listCharges({ customer }) {
      return db.prepare("SELECT identifier, value, ts FROM fx_meter_events WHERE customer = ? ORDER BY ts DESC").all(customer)
        .map((e, i) => ({
          id: e.identifier,
          amount: e.value * unit(db),
          created: e.ts,
          gap: i % 7 === 3 ? "purged" : i % 5 === 2 ? "unlinked" : "no_record",
        }));
    },
    async thresholdInvoice({ customer, threshold }) {
      const p = await this.preview({ customer });
      if (p.total < threshold) return null;
      const existing = db.prepare("SELECT * FROM fx_invoices WHERE customer = ? AND reason = 'threshold'").get(customer);
      if (existing) return { id: existing.id, amount: existing.amount, duplicate: true };
      const id = "in_" + ulid();
      db.prepare("INSERT INTO fx_invoices (id, customer, amount, reason, created) VALUES (?,?,?,?,?)")
        .run(id, customer, p.total, "threshold", now());
      return { id, amount: p.total, duplicate: false };
    },
  };
}

/* ---------------- live adapter: real Stripe, sandbox key required ---------------- */
function sandboxKey() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  if (!/^(?:sk|rk)_test_/.test(key)) throw new Error("Outcome Meter requires a Stripe test-mode key");
  return key;
}

async function stripeFetch(path, form) {
  const key = sandboxKey();
  const res = await fetch("https://api.stripe.com" + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || "Stripe error " + res.status);
    err.status = res.status; err.code = json?.error?.code; err.type = json?.error?.type;
    throw err;
  }
  return json;
}

function live(db) {
  const customer = () => process.env.STRIPE_CUSTOMER_ID || getConfig(db, "stripe_customer_id", null);
  return {
    mode: "live",
    async ping() { return { ok: true, mode: "live" }; },
    async meterEvent({ identifier, customer: c, value, timestamp }) {
      const body = {
        event_name: process.env.STRIPE_METER_EVENT_NAME || "resolution",
        identifier,
        "payload[stripe_customer_id]": c || customer(),
        "payload[value]": String(value),
      };
      if (timestamp) body.timestamp = String(timestamp);
      const r = await stripeFetch("/v1/billing/meter_events", body);
      return { id: r.identifier || r.id, duplicate: false };
    },
    async preview({ customer: c }) {
      const r = await stripeFetch("/v1/invoices/create_preview", { customer: c || customer(), subscription: process.env.STRIPE_SUBSCRIPTION_ID || "" });
      const priceId = process.env.STRIPE_PRICE_ID;
      const sourceLines = r.lines?.data || [];
      const lines = sourceLines.map(l => ({
        description: l.description || "Usage",
        quantity: l.quantity ?? 0,
        unit_amount: Number(l.pricing?.unit_amount_decimal ?? l.price?.unit_amount_decimal ?? l.price?.unit_amount ?? 0),
        amount: l.amount ?? 0,
      }));
      const metered = lines.filter((l, i) => {
        const source = sourceLines[i];
        const currentPrice = source.pricing?.price_details?.price;
        if (priceId) return (currentPrice || source.price?.id) === priceId;
        return source.price?.recurring?.usage_type ? source.price.recurring.usage_type === "metered" : l.unit_amount > 0;
      });
      const quantity = metered.reduce((n, l) => n + (l.quantity || 0), 0);
      const subtotal = metered.reduce((n, l) => n + l.amount, 0);
      const total = r.total ?? subtotal;
      return { currency: r.currency || currency(db), quantity, unit_amount: metered[0]?.unit_amount || unit(db), subtotal, credits: Math.max(0, subtotal - total), total, lines, last_event_ts: Math.floor(Date.now() / 1000), settled: true };
    },
    async creditNote({ customer: c, amount, description, invoice }) {
      const inv = invoice || process.env.STRIPE_INVOICE_ID;
      if (!inv) throw new Error("No finalized invoice to credit yet. Advance the test clock first, or credit with a negative invoice item.");
      const r = await stripeFetch("/v1/credit_notes", {
        invoice: inv,
        "lines[0][type]": "custom_line_item",
        "lines[0][description]": description,
        "lines[0][quantity]": "1",
        "lines[0][unit_amount]": String(amount),
        credit_amount: String(amount),
        memo: description,
        reason: "order_change",
      });
      return { id: r.id, amount };
    },
    async createDispute() {
      throw new Error("Disputes cannot be created by API in live mode. Use test card 4000000000000259 in the sandbox, then paste the dispute id.");
    },
    async submitEvidence({ dispute_id, evidence }) {
      const body = { submit: "true" };
      for (const [k, v] of Object.entries(evidence)) body["evidence[" + k + "]"] = String(v);
      const r = await stripeFetch("/v1/disputes/" + dispute_id, body);
      return { id: r.id, status: r.status, has_evidence: !!r.evidence_details?.has_evidence };
    },
    async listCharges({ customer: c }) {
      const key = sandboxKey();
      const res = await fetch("https://api.stripe.com/v1/invoices?limit=100&customer=" + encodeURIComponent(c || customer()), { headers: { Authorization: "Bearer " + key } });
      const json = await res.json();
      const out = [];
      for (const inv of json.data || []) {
        const lr = await fetch("https://api.stripe.com/v1/invoices/" + inv.id + "/lines?limit=100", { headers: { Authorization: "Bearer " + key } });
        const lj = await lr.json();
        for (const l of lj.data || []) {
          if (l.type === "subscription" && l.price?.recurring?.usage_type === "metered") {
            out.push({ id: (l.metadata && l.metadata.record_id) || l.id, amount: l.amount || 0, created: l.period?.start || inv.created });
          }
        }
      }
      return out;
    },
    async thresholdInvoice() { return null; },
  };
}

export function getStripe(db) {
  const mode = (process.env.STRIPE_MODE || getConfig(db, "stripe_mode", "fixture")).toLowerCase();
  return mode === "live" ? live(db) : fixture(db);
}
