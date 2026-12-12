import { canonicalJson, sha256, ulid } from "./util.mjs";
import { GENESIS, lastRecord, lastEvent, allRecords, allEvents } from "./db.mjs";

export const HASHED_FIELDS = [
  "id","tenant_id","stripe_customer_id","stripe_subscription_id","ticket_id","input_hash",
  "input_excerpt","answer_hash","answer_excerpt","tool_calls","model","tokens_in","tokens_out",
  "cost_micros","latency_ms","rule_id","rule_version","verdict","verdict_reason","counterfactual",
  "decided_at","delivered_at","price_unit_amount","currency","charge_micros","meter_event_id",
  "invoice_id","invoice_line_id","prev_hash","created_at",
];

export function recordHash(rec) {
  const body = {};
  for (const f of HASHED_FIELDS) body[f] = rec[f] ?? null;
  body.tool_calls = typeof body.tool_calls === "string" ? JSON.parse(body.tool_calls || "[]") : (body.tool_calls || []);
  return sha256(String(rec.prev_hash) + "|" + canonicalJson(body));
}

export function appendRecord(db, fields) {
  const prev = lastRecord(db);
  const rec = {
    ...fields,
    prev_hash: prev ? prev.hash : GENESIS,
    created_at: new Date().toISOString(),
  };
  rec.id = rec.id || "ev_" + ulid();
  rec.tool_calls = JSON.stringify(rec.tool_calls || []);
  rec.hash = recordHash(rec);
  const cols = HASHED_FIELDS.concat(["hash"]);
  const sql = `INSERT INTO records (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(sql).run(...cols.map(c => rec[c] ?? null));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return rec;
}

export function eventHash(ev) {
  const body = { id: ev.id, record_id: ev.record_id, type: ev.type, payload: ev.payload, actor: ev.actor, created_at: ev.created_at, prev_hash: ev.prev_hash };
  return sha256(String(ev.prev_hash) + "|" + canonicalJson(body));
}

export function appendEvent(db, { record_id, type, payload = {}, actor = "system" }) {
  const prev = lastEvent(db);
  const ev = {
    id: "evt_" + ulid(),
    record_id, type, payload: JSON.stringify(payload), actor,
    prev_hash: prev ? prev.hash : GENESIS,
    created_at: new Date().toISOString(),
  };
  ev.hash = eventHash(ev);
  const cols = ["id","record_id","type","payload","actor","prev_hash","hash","created_at"];
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`INSERT INTO events (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
      .run(...cols.map(c => ev[c]));
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  return ev;
}

function walk(rows, hashFn, label) {
  let prev = GENESIS;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.prev_hash !== prev) {
      return { records: rows.length, intact: false, first_bad_id: row.id, first_bad_index: i + 1, broken: `${label}: chain gap before record ${i + 1}` };
    }
    const recomputed = hashFn(row);
    if (recomputed !== row.hash) {
      return { records: rows.length, intact: false, first_bad_id: row.id, first_bad_index: i + 1, broken: `${label}: record ${i + 1} does not match its hash` };
    }
    prev = row.hash;
  }
  return { records: rows.length, intact: true, first_bad_id: null, first_bad_index: null, broken: null };
}

export function verifyChain(db) {
  const r = walk(allRecords(db), recordHash, "records");
  const e = walk(allEvents(db), eventHash, "events");
  return {
    records: r.records, events: e.records,
    intact: r.intact && e.intact,
    first_bad_id: r.first_bad_id || e.first_bad_id,
    first_bad_index: r.first_bad_index || e.first_bad_index,
    broken: r.broken || e.broken,
    checked_at: new Date().toISOString(),
  };
}
