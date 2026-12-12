-- outcome-meter schema, Cloudflare D1 edition. Mirrors lib/db.mjs exactly.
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
  created INTEGER NOT NULL,
  due_by INTEGER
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

CREATE TRIGGER IF NOT EXISTS records_no_update BEFORE UPDATE ON records
BEGIN SELECT RAISE(ABORT, 'records is append-only'); END;
CREATE TRIGGER IF NOT EXISTS records_no_delete BEFORE DELETE ON records
BEGIN SELECT RAISE(ABORT, 'records is append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
BEGIN SELECT RAISE(ABORT, 'events is append-only'); END;
