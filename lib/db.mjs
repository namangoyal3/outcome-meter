import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export const GENESIS = "0".repeat(64);

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  stripe_customer_id TEXT NOT NULL,
  stripe_subscription_id TEXT,
  ticket_id TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  input_excerpt TEXT,
  answer_hash TEXT NOT NULL,
  answer_excerpt TEXT,
  tool_calls TEXT NOT NULL DEFAULT '[]',
  model TEXT,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  rule_id TEXT NOT NULL,
  rule_version INTEGER NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('delivered','not_delivered')),
  verdict_reason TEXT NOT NULL,
  counterfactual TEXT NOT NULL DEFAULT '',
  decided_at TEXT NOT NULL,
  delivered_at INTEGER NOT NULL,
  price_unit_amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  charge_micros INTEGER NOT NULL,
  meter_event_id TEXT,
  invoice_id TEXT,
  invoice_line_id TEXT,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  actor TEXT NOT NULL DEFAULT 'system',
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idempotency (
  key TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fx_config (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fx_meter_events (
  identifier TEXT PRIMARY KEY,
  customer TEXT NOT NULL,
  value INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  event_id TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT 'resolution'
);
CREATE TABLE IF NOT EXISTS fx_credits (
  id TEXT PRIMARY KEY,
  customer TEXT NOT NULL,
  amount INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fx_disputes (
  id TEXT PRIMARY KEY,
  customer TEXT NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL,
  has_evidence INTEGER NOT NULL DEFAULT 0,
  evidence TEXT,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fx_webhooks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  signature TEXT NOT NULL DEFAULT 'verified',
  verified INTEGER NOT NULL DEFAULT 1,
  attempts INTEGER NOT NULL DEFAULT 1,
  dedupe_hits INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'delivered',
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fx_api_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  ms INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 1,
  error_class TEXT,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fx_invoices (
  id TEXT PRIMARY KEY,
  customer TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created INTEGER NOT NULL
);
`;

const APPEND_ONLY = `
CREATE TRIGGER IF NOT EXISTS records_no_update BEFORE UPDATE ON records
BEGIN SELECT RAISE(ABORT, 'records is append-only'); END;
CREATE TRIGGER IF NOT EXISTS records_no_delete BEFORE DELETE ON records
BEGIN SELECT RAISE(ABORT, 'records is append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
`;

export function openDb(file = process.env.DB_FILE || path.join(process.cwd(), "data.db")) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  try { db.exec("ALTER TABLE fx_disputes ADD COLUMN due_by INTEGER"); } catch { /* column already there */ }
  db.exec(APPEND_ONLY);
  return db;
}

export function logApiCall(db, { method = "POST", path, status, ms = 0, attempts = 1, error_class = null }) {
  db.prepare("INSERT INTO fx_api_calls (method, path, status, ms, attempts, error_class, created) VALUES (?,?,?,?,?,?,?)")
    .run(method, path, status, ms, attempts, error_class, Math.floor(Date.now() / 1000));
}

export function wipe(db) {
  db.exec(`
    DROP TRIGGER IF EXISTS records_no_update; DROP TRIGGER IF EXISTS records_no_delete;
    DROP TRIGGER IF EXISTS events_no_update; DROP TRIGGER IF EXISTS events_no_delete;
    DELETE FROM records; DELETE FROM events; DELETE FROM idempotency;
    DELETE FROM fx_meter_events; DELETE FROM fx_credits; DELETE FROM fx_disputes; DELETE FROM fx_invoices;
    DELETE FROM fx_webhooks; DELETE FROM fx_api_calls;
  `);
  db.exec(APPEND_ONLY);
}
export function rearmTriggers(db) { db.exec(APPEND_ONLY); }
export function dropTriggers(db) {
  db.exec(`DROP TRIGGER IF EXISTS records_no_update; DROP TRIGGER IF EXISTS records_no_delete;
           DROP TRIGGER IF EXISTS events_no_update; DROP TRIGGER IF EXISTS events_no_delete;`);
}

export function getConfig(db, k, dflt = null) {
  const row = db.prepare("SELECT v FROM fx_config WHERE k = ?").get(k);
  return row ? row.v : dflt;
}
export function setConfig(db, k, v) {
  db.prepare("INSERT INTO fx_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(k, String(v));
}

export const lastRecord = (db) =>
  db.prepare("SELECT * FROM records ORDER BY rowid DESC LIMIT 1").get() || null;
export const lastEvent = (db) =>
  db.prepare("SELECT * FROM events ORDER BY rowid DESC LIMIT 1").get() || null;
export const getRecord = (db, id) => db.prepare("SELECT * FROM records WHERE id = ?").get(id) || null;
export const listRecords = (db, limit = 50) =>
  db.prepare("SELECT * FROM records ORDER BY rowid DESC LIMIT ?").all(limit);
export const countRecords = (db) => db.prepare("SELECT COUNT(*) AS n FROM records").get().n;
export const allRecords = (db) => db.prepare("SELECT * FROM records ORDER BY rowid ASC").all();
export const allEvents = (db) => db.prepare("SELECT * FROM events ORDER BY rowid ASC").all();
export const eventsForRecord = (db, recordId) =>
  db.prepare("SELECT * FROM events WHERE record_id = ? ORDER BY rowid ASC").all(recordId);
export const findIdempotency = (db, key) =>
  db.prepare("SELECT * FROM idempotency WHERE key = ?").get(key) || null;
