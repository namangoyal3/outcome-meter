import assert from "node:assert/strict";
import { test } from "node:test";
import { getStripe } from "../lib/stripe.mjs";
import { invoicePage } from "../lib/views.mjs";

function setEnv(t, values) {
  const original = {};
  for (const [key, value] of Object.entries(values)) {
    original[key] = process.env[key];
    if (value == null) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("sends a nested Stripe meter event payload and preserves its record identifier", async (t) => {
  setEnv(t, { STRIPE_MODE: "live", STRIPE_SECRET_KEY: "rk_test_mock", STRIPE_CUSTOMER_ID: "cus_test", STRIPE_METER_EVENT_NAME: "demo_resolution" });
  const fetch = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.stripe.com/v1/billing/meter_events");
    assert.equal(init.method, "POST");
    assert.deepEqual(Object.fromEntries(new URLSearchParams(init.body)), {
      event_name: "demo_resolution", identifier: "ev_demo", "payload[stripe_customer_id]": "cus_test", "payload[value]": "1", timestamp: "1797081600",
    });
    return Response.json({ identifier: "ev_demo" });
  });
  const event = await getStripe({}).meterEvent({ identifier: "ev_demo", value: 1, timestamp: 1797081600 });
  assert.equal(event.id, "ev_demo");
  assert.equal(fetch.mock.callCount(), 1);
});

test("reads current and legacy prices and excludes unrelated fixed lines from usage", async (t) => {
  setEnv(t, { STRIPE_MODE: "live", STRIPE_SECRET_KEY: "sk_test_mock", STRIPE_CUSTOMER_ID: "cus_test", STRIPE_SUBSCRIPTION_ID: "sub_test", STRIPE_PRICE_ID: "price_usage" });
  const sandboxResponses = [
    { quantity: 2, amount: 15000, pricing: { unit_amount_decimal: "7500", price_details: { price: "price_usage" } } },
    { quantity: 2, amount: 15000, price: { id: "price_usage", unit_amount: 7500 } },
  ];
  const fetch = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.stripe.com/v1/invoices/create_preview");
    assert.deepEqual(Object.fromEntries(new URLSearchParams(init.body)), { customer: "cus_test", subscription: "sub_test" });
    const usage = sandboxResponses.shift();
    const fixed = { quantity: 1, amount: 1000, pricing: { unit_amount_decimal: "1000", price_details: { price: "price_fixed" } } };
    return Response.json({ currency: "usd", total: 16000, lines: { data: [usage, fixed] } });
  });
  for (let i = 0; i < 2; i++) {
    const preview = await getStripe({}).preview({});
    assert.deepEqual({ quantity: preview.quantity, unit: preview.unit_amount, subtotal: preview.subtotal, total: preview.total }, { quantity: 2, unit: 7500, subtotal: 15000, total: 16000 });
  }
  assert.equal(fetch.mock.callCount(), 2);
});

test("rejects non-test credentials without touching Stripe; fixture mode still works", async (t) => {
  setEnv(t, { STRIPE_MODE: "live", STRIPE_SECRET_KEY: "sk_live_mock", STRIPE_CUSTOMER_ID: "cus_test" });
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("unexpected network request"); });
  await assert.rejects(() => getStripe({}).meterEvent({ identifier: "ev_demo", value: 1 }), /requires a Stripe test-mode key/);
  await assert.rejects(() => getStripe({}).listCharges({}), /requires a Stripe test-mode key/);
  process.env.STRIPE_MODE = "fixture";
  assert.equal(getStripe({}).mode, "fixture");
  assert.equal(fetch.mock.callCount(), 0);
});

test("labels fixture preview as simulated and Stripe test-mode preview separately", () => {
  const preview = { currency: "usd", lines: [], quantity: 0, subtotal: 0, total: 0, settled: true };
  assert.match(invoicePage({ preview, records: [] }), /Simulated Stripe invoice preview using fixture data/);
  assert.match(invoicePage({ preview, records: [], mode: "live" }), /Invoice preview from Stripe test mode/);
});
