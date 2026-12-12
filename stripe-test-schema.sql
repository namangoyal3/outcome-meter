-- Apply only to the separate Stripe test Worker database, after schema.sql.
CREATE TABLE IF NOT EXISTS stripe_test_runs (
  id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  accepted_at INTEGER
);
