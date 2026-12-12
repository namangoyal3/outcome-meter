import assert from "node:assert/strict";
import fs from "node:fs";
import { register } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

register("data:text/javascript," + encodeURIComponent(`
export async function resolve(specifier, context, nextResolve) {
  if (specifier.endsWith("/app.css")) return { url: "data:text/javascript,export default ''", shortCircuit: true };
  if (specifier.endsWith("/coverage.json")) return { url: "data:text/javascript,export default {}", shortCircuit: true };
  return nextResolve(specifier, context);
}`), import.meta.url);
const { default: worker } = await import("../worker.mjs");
const fixture = {
  STRIPE_MODE: "stripe-test", STRIPE_SECRET_KEY: "rk_test_fake",
  STRIPE_CUSTOMER_ID: "cus_synthetic", STRIPE_SUBSCRIPTION_ID: "sub_synthetic",
  STRIPE_PRICE_ID: "price_synthetic", STRIPE_METER_EVENT_NAME: "outcome_meter.verified_outcome",
  STRIPE_UNIT_AMOUNT: "500", STRIPE_DEMO_RUN_TOKEN: "test-operator-token-long-enough",
  SESSION_SECRET: "test-session-secret-definitely-long-enough",
};
function makeDb(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  for (const file of ["schema.sql", "stripe-test-schema.sql"]) sql.exec(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8"));
  return {
    sql,
    DB: { prepare: statement => ({ bind: (...args) => ({
      run: async () => sql.prepare(statement).run(...args),
      all: async () => ({ results: sql.prepare(statement).all(...args) }),
      first: async () => sql.prepare(statement).get(...args),
    }) }) },
  };
}
const get = path => new Request("https://separate-demo.example" + path);
const run = (operator = fixture.STRIPE_DEMO_RUN_TOKEN, ticket = "A-1042") =>
  new Request("https://separate-demo.example/api/run", { method: "POST", body: new URLSearchParams({ operator_token: operator, ticket_id: ticket }) });

test("Worker creates a real-shaped Stripe request, saves its receipt, and reads provider preview", async (t) => {
  const { sql, DB } = makeDb(t);
  const env = { ...fixture, DB };
  let receipt, count = 0;
  const fetcher = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.headers.Authorization, "Bearer rk_test_fake");
    const fields = Object.fromEntries(opts.body);
    if (url.endsWith("/billing/meter_events")) {
      count++;
      assert.deepEqual(fields, { identifier: opts.headers["Idempotency-Key"], timestamp: fields.timestamp,
        event_name: "outcome_meter.verified_outcome", "payload[stripe_customer_id]": "cus_synthetic", "payload[value]": "1" });
      assert.match(fields.identifier, /^ev_[a-f0-9]{64}$/);
      if (count === 1) { receipt = fields; throw new Error("simulated response loss"); }
      assert.deepEqual(fields, receipt);
      return Response.json({ identifier: fields.identifier });
    }
    assert.equal(url, "https://api.stripe.com/v1/invoices/create_preview");
    assert.deepEqual(fields, { customer: "cus_synthetic", subscription: "sub_synthetic" });
    return Response.json({ livemode: false, customer: fields.customer, currency: "usd", total: 2000,
      lines: { data: [{ pricing: { price_details: { price: "price_synthetic" } }, amount: 2000, quantity: 4 }] } });
  });
  assert.equal((await worker.fetch(run("wrong"), env)).status, 403);
  assert.equal((await worker.fetch(run(fixture.STRIPE_DEMO_RUN_TOKEN, "A-1043"), env)).status, 403);
  assert.equal(fetcher.mock.callCount(), 0);
  assert.equal((await worker.fetch(run(), env)).status, 500);
  assert.equal((await worker.fetch(run(), env)).status, 303);
  assert.equal((await worker.fetch(run(), env)).status, 303);
  assert.equal(fetcher.mock.callCount(), 2);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM fx_meter_events").get().n, 0);
  assert.equal(sql.prepare("SELECT meter_event_id FROM records").get().meter_event_id, receipt.identifier);
  assert.match(await (await worker.fetch(get("/stripe"), env)).text(), new RegExp(receipt.identifier));
  assert.match(await (await worker.fetch(get("/invoice"), env)).text(), /4 outcome units.*Invoice total: \$20\.00/);
  assert.equal((await worker.fetch(get("/buyer"), env)).status, 404);
  assert.equal(fetcher.mock.callCount(), 3);
});

test("missing and live credentials fail closed; fixture config stays offline", async (t) => {
  const { DB } = makeDb(t);
  const fetcher = t.mock.method(globalThis, "fetch", async () => { throw Error("network was not permitted"); });
  assert.equal((await worker.fetch(run(), { ...fixture, DB, STRIPE_SECRET_KEY: "sk_live_fake" })).status, 500);
  assert.equal((await worker.fetch(get("/invoice"), { ...fixture, DB, STRIPE_PRICE_ID: "" })).status, 500);
  assert.equal((await worker.fetch(get("/runs"), { DB })).status, 200);
  assert.equal((await worker.fetch(get("/stripe"), { DB, STRIPE_MODE: "live" })).status, 503);
  assert.equal(fetcher.mock.callCount(), 0);
});
