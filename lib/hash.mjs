/* Pure hashing: no database, no node built-ins, so the same code runs in Node and on Workers. */
import { canonicalJson, sha256Hex } from "./wcrypto.mjs";

export const GENESIS = "0".repeat(64);

export const HASHED_FIELDS = [
  "id","tenant_id","stripe_customer_id","stripe_subscription_id","ticket_id","input_hash",
  "input_excerpt","answer_hash","answer_excerpt","tool_calls","model","tokens_in","tokens_out",
  "cost_micros","latency_ms","rule_id","rule_version","verdict","verdict_reason","counterfactual",
  "decided_at","delivered_at","price_unit_amount","currency","charge_micros","meter_event_id",
  "invoice_id","invoice_line_id","prev_hash","created_at",
];

export async function recordHash(rec) {
  const body = {};
  for (const f of HASHED_FIELDS) body[f] = rec[f] ?? null;
  body.tool_calls = typeof body.tool_calls === "string" ? JSON.parse(body.tool_calls || "[]") : (body.tool_calls || []);
  return sha256Hex(String(rec.prev_hash) + "|" + canonicalJson(body));
}

export async function eventHash(ev) {
  const body = { id: ev.id, record_id: ev.record_id, type: ev.type, payload: ev.payload, actor: ev.actor, created_at: ev.created_at, prev_hash: ev.prev_hash };
  return sha256Hex(String(ev.prev_hash) + "|" + canonicalJson(body));
}
