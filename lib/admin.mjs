/* Admin read models: the team view and the Stripe view. Reads only, no writes. */
import { allRecords } from "./db.mjs";
import { verifyChain } from "./chain.mjs";
import { evaluate, RULE_ID, RULE_VERSION } from "./rule.mjs";

const now = () => Math.floor(Date.now() / 1000);

export function disputeRows(db) {
  const rows = db.prepare("SELECT * FROM fx_disputes ORDER BY created DESC").all();
  return rows.map(d => {
    let fields = {};
    try { fields = JSON.parse(d.evidence || "{}"); } catch { fields = {}; }
    const keys = ["record_hash", "ticket_id", "rule", "counterfactual", "evidence_url"];
    const filled = keys.filter(k => fields[k]).length;
    const due = d.due_by || null;
    return {
      ...d,
      due_in_days: due ? Math.ceil((due - now()) / 86400) : null,
      packet: Math.round((filled / keys.length) * 100),
      fields_filled: filled,
      fields_total: keys.length,
    };
  });
}

export function teamSnapshot(db) {
  const chain = verifyChain(db);
  const today = new Date().toISOString().slice(0, 10);
  const recordsToday = db.prepare("SELECT COUNT(*) AS n FROM records WHERE substr(created_at,1,10) = ?").get(today).n;
  const disputes = disputeRows(db);
  const open = disputes.filter(d => d.status === "needs_response" || d.status === "under_review");
  return { chain, records_today: recordsToday, open_disputes: open.length, disputes };
}

export function queryRecords(db, { verdict = "", rule = "", customer = "", from = "", to = "", limit = 50 } = {}) {
  const where = [], args = [];
  if (verdict) { where.push("verdict = ?"); args.push(verdict); }
  if (rule) { where.push("rule_version = ?"); args.push(Number(rule)); }
  if (customer) { where.push("stripe_customer_id LIKE ?"); args.push("%" + customer + "%"); }
  if (from) { where.push("substr(created_at,1,10) >= ?"); args.push(from); }
  if (to) { where.push("substr(created_at,1,10) <= ?"); args.push(to); }
  const sql = "SELECT * FROM records" + (where.length ? " WHERE " + where.join(" AND ") : "") + " ORDER BY rowid DESC LIMIT ?";
  const rows = db.prepare(sql).all(...args, limit);
  const total = db.prepare("SELECT COUNT(*) AS n FROM records" + (where.length ? " WHERE " + where.join(" AND ") : "")).get(...args).n;
  return { rows, total, filtered: where.length > 0 };
}

export function ruleInfo(db) {
  const rows = allRecords(db);
  let flips = 0, evaluated = 0, skipped = 0;
  const flipRows = [];
  for (const r of rows) {
    let calls = [];
    try { calls = JSON.parse(r.tool_calls || "[]"); } catch { calls = []; }
    const answer = String(r.answer_excerpt || "");
    if (!answer) { skipped++; continue; }
    const v = evaluate({ tool_calls: calls, answer_text: answer });
    evaluated++;
    if (v.verdict !== r.verdict) {
      flips++;
      if (flipRows.length < 5) flipRows.push({ id: r.id, was: r.verdict, now: v.verdict, reason: v.reason });
    }
  }
  const live = rows.filter(r => r.rule_id === RULE_ID && r.rule_version === RULE_VERSION);
  return {
    id: RULE_ID, version: RULE_VERSION,
    since: live.length ? live[0].created_at : null,
    records_at_version: live.length,
    evaluated, flips, skipped, flipRows,
    basis: "stored tool calls and answer excerpts",
  };
}

export function auditLog(db, limit = 40) {
  return db.prepare(`SELECT created_at, kind, ref, action, actor FROM (
      SELECT created_at, 'record' AS kind, id AS ref, 'record written' AS action, 'system' AS actor FROM records
      UNION ALL
      SELECT created_at, 'event' AS kind, record_id AS ref, type AS action, actor FROM events
    ) ORDER BY created_at DESC LIMIT ?`).all(limit);
}

export function stripeView(db) {
  const calls = db.prepare("SELECT * FROM fx_api_calls ORDER BY created DESC LIMIT 300").all();
  const errors = calls.filter(c => c.status >= 400);
  const byClass = {};
  for (const e of errors) { const k = e.error_class || "unknown"; byClass[k] = (byClass[k] || 0) + 1; }
  const lastMinute = calls.filter(c => c.created >= now() - 60).length;
  const meterRows = db.prepare(`SELECT m.identifier, m.event_id, m.value, m.ts, r.id AS record_id
      FROM fx_meter_events m LEFT JOIN records r ON r.id = m.identifier
      ORDER BY m.ts DESC LIMIT 40`).all();
  const meterTotal = db.prepare("SELECT COUNT(*) AS n FROM fx_meter_events").get().n;
  const meterFailed = db.prepare("SELECT COUNT(*) AS n FROM fx_api_calls WHERE path LIKE '%meter_event%' AND status >= 400").get().n;
  const meterRetried = db.prepare("SELECT COALESCE(SUM(attempts - 1), 0) AS n FROM fx_api_calls WHERE path LIKE '%meter_event%'").get().n;
  const previews = db.prepare("SELECT COUNT(*) AS n FROM fx_api_calls WHERE path LIKE '%invoice%'").get().n;
  const credits = db.prepare("SELECT * FROM fx_credits ORDER BY created DESC LIMIT 20").all();
  const creditTotal = db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM fx_credits").get().n;
  const hooks = db.prepare("SELECT * FROM fx_webhooks ORDER BY created DESC LIMIT 40").all();
  const hookStats = db.prepare(`SELECT COUNT(*) AS n,
      COALESCE(SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END),0) AS verified,
      COALESCE(SUM(CASE WHEN verified = 0 THEN 1 ELSE 0 END),0) AS failed,
      COALESCE(SUM(attempts - 1),0) AS retries,
      COALESCE(SUM(dedupe_hits),0) AS dedupe
    FROM fx_webhooks`).get();
  return {
    meter: { rows: meterRows, total: meterTotal, failed: meterFailed, retried: meterRetried },
    invoice: { previews, credits, credit_total: creditTotal },
    webhooks: { rows: hooks, stats: hookStats },
    health: { calls: calls.length, errors: errors.length, byClass, last: errors[0] || null, lastMinute, limit: 25 },
  };
}
