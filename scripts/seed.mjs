import { openDb, wipe, setConfig, countRecords } from "../lib/db.mjs";
import { appendRecord, appendEvent } from "../lib/chain.mjs";
import { sha256, excerpt, ulid } from "../lib/util.mjs";
import { RULE_ID, RULE_VERSION } from "../lib/rule.mjs";

const db = openDb();
wipe(db);
const UNIT = 7500, CUSTOMER = "cus_demo", COVERED = 75, TOTAL = 128;
setConfig(db, "stripe_customer_id", CUSTOMER);
setConfig(db, "unit_amount", UNIT);
setConfig(db, "stripe_mode", process.env.STRIPE_MODE || "fixture");

const now = Math.floor(Date.now() / 1000);
for (let i = 0; i < TOTAL; i++) {
  const ts = now - i * 6 * 3600;
  if (i < COVERED) {
    const id = "ev_" + ulid();
    const q = `Ticket ${1000 + i}: customer asks about order ${80000 + i}.`;
    const a = `Answered from kb-orders. Order ${80000 + i} shipped and the refund window is open, per kb-refunds-timing.`;
    appendRecord(db, {
      id, tenant_id: "t_demo", stripe_customer_id: CUSTOMER, stripe_subscription_id: "sub_demo",
      ticket_id: `T-${1000 + i}`, input_hash: sha256(q), input_excerpt: excerpt(q),
      answer_hash: sha256(a), answer_excerpt: excerpt(a),
      tool_calls: [{ name: "search_kb", args: { q: "orders" } }, { name: "close_ticket", args: { code: "resolved" } }],
      model: "gpt-6-luna", tokens_in: 700 + i, tokens_out: 80 + (i % 40), cost_micros: 18000 + i * 137, latency_ms: 1500 + i,
      rule_id: RULE_ID, rule_version: RULE_VERSION, verdict: "delivered",
      verdict_reason: "The run closed the ticket with the resolution code resolved and cited a knowledge base article.",
      counterfactual: "This would have been not delivered if the ticket had been escalated, reopened, or answered without a source.",
      decided_at: new Date(ts * 1000).toISOString(), delivered_at: ts,
      price_unit_amount: UNIT, currency: "usd", charge_micros: UNIT, meter_event_id: "mbev_seed_" + i,
    });
    db.prepare("INSERT INTO fx_meter_events (identifier, customer, value, ts, event_id) VALUES (?,?,?,?,?)")
      .run(id, CUSTOMER, 1, ts, "mbev_seed_" + i);
  } else {
    db.prepare("INSERT INTO fx_meter_events (identifier, customer, value, ts, event_id) VALUES (?,?,?,?,?)")
      .run("legacy_" + i, CUSTOMER, 1, ts, "mbev_legacy_" + i);
  }
}
/* --- a few customer events, so the chain has reads as well as writes --- */
{
  const recent = db.prepare("SELECT id FROM records ORDER BY rowid DESC LIMIT 3").all();
  if (recent[0]) appendEvent(db, { record_id: recent[0].id, type: "viewed", actor: "customer", payload: { via: "signed link" } });
  if (recent[1]) appendEvent(db, { record_id: recent[1].id, type: "viewed", actor: "customer", payload: { via: "signed link" } });
  if (recent[2]) appendEvent(db, { record_id: recent[2].id, type: "upheld", actor: "merchant", payload: { note: "dispute answered with the record" } });
}

/* --- admin fixtures: a dispute queue, webhook deliveries, and API calls --- */
const d1 = "dp_" + ulid();
db.prepare("INSERT INTO fx_disputes (id, customer, amount, status, has_evidence, evidence, created, due_by) VALUES (?,?,?,?,?,?,?,?)")
  .run(d1, CUSTOMER, UNIT * 3, "needs_response", 0, JSON.stringify({ record_hash: "a1b2c3d4", ticket_id: "T-1045" }), now - 2 * 86400, now + 5 * 86400);
const d2 = "dp_" + ulid();
db.prepare("INSERT INTO fx_disputes (id, customer, amount, status, has_evidence, evidence, created, due_by) VALUES (?,?,?,?,?,?,?,?)")
  .run(d2, CUSTOMER, UNIT, "under_review", 1, JSON.stringify({ record_hash: "9f8e7d6c", ticket_id: "T-1010", rule: "rule_support_v1 v1", counterfactual: "not delivered if escalated", evidence_url: "/evidence/ev_x" }), now - 9 * 86400, now + 2 * 86400);

const hooks = [
  ["invoice.paid", "verified", 1, 0, now - 3600],
  ["invoice.created", "verified", 1, 0, now - 7200],
  ["customer.subscription.updated", "verified", 1, 1, now - 9000],
  ["invoice.payment_failed", "verified", 3, 0, now - 40000],
  ["billing.meter.error_report_triggered", "verified", 1, 0, now - 50000],
  ["invoice.paid", "invalid", 2, 0, now - 90000],
];
for (const [type, sig, attempts, dedupe, created] of hooks) {
  db.prepare("INSERT INTO fx_webhooks (id, type, signature, verified, attempts, dedupe_hits, status, created) VALUES (?,?,?,?,?,?,?,?)")
    .run("evt_" + ulid(), type, sig, sig === "verified" ? 1 : 0, attempts, dedupe, "delivered", created);
}

const calls = [
  ["POST", "/v1/billing/meter_events", 200, 12, 1, null, now - 3600],
  ["POST", "/v1/billing/meter_events", 429, 90, 3, "rate_limit", now - 7200],
  ["GET", "/v1/invoices/preview", 200, 31, 1, null, now - 7200],
  ["POST", "/v1/credit_notes", 200, 44, 1, null, now - 9000],
  ["GET", "/v1/invoices", 200, 58, 1, null, now - 40000],
  ["POST", "/v1/disputes/dp_x/evidence", 400, 12, 1, "invalid_request", now - 50000],
  ["POST", "/v1/billing/meter_events", 500, 240, 2, "api_error", now - 90000],
  ["GET", "/v1/subscriptions", 200, 22, 1, null, now - 100000],
];
for (const [method, path, status, ms, attempts, cls, created] of calls) {
  db.prepare("INSERT INTO fx_api_calls (method, path, status, ms, attempts, error_class, created) VALUES (?,?,?,?,?,?,?)")
    .run(method, path, status, ms, attempts, cls, created);
}

console.log(`seeded: ${TOTAL} charges, ${COVERED} with records, ${TOTAL - COVERED} without, ${countRecords(db)} records in the chain`);
