const ORIGIN = "https://api.stripe.com";
export const SANDBOX_MODE = "stripe-test";

export function sandboxConfig(env) {
  const { STRIPE_SECRET_KEY: key, STRIPE_CUSTOMER_ID: customer, STRIPE_SUBSCRIPTION_ID: subscription,
    STRIPE_PRICE_ID: price, STRIPE_METER_EVENT_NAME: event, STRIPE_DEMO_RUN_TOKEN: token, SESSION_SECRET: session } = env;
  const amount = Number(env.STRIPE_UNIT_AMOUNT);
  if (!/^(?:rk|sk)_test_/.test(key || "") || !/^cus_/.test(customer || "") ||
      !/^sub_/.test(subscription || "") || !/^price_/.test(price || "") ||
      !event || event.length > 100 || !Number.isSafeInteger(amount) || amount <= 0 ||
      !token || token.length < 24 || !session || session.length < 32) {
    throw new Error("Stripe test configuration is incomplete; no fallback or real-mode requests are allowed.");
  }
  return { key, customer, subscription, price, event, amount, token };
}

async function stripePost(cfg, path, fields, idempotencyKey, fetcher) {
  const headers = { Authorization: "Bearer " + cfg.key, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2026-11-18.endive" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const response = await fetcher(ORIGIN + path, { method: "POST", headers, body: new URLSearchParams(fields), redirect: "error" });
  if (!response.ok) throw new Error("Stripe test mode returned HTTP " + response.status + ".");
  return response.json();
}

export async function sendTestOutcome(env, identifier, timestamp, fetcher = fetch) {
  const cfg = sandboxConfig(env);
  const result = await stripePost(cfg, "/v1/billing/meter_events", {
    identifier, timestamp: String(timestamp), event_name: cfg.event,
    "payload[stripe_customer_id]": cfg.customer, "payload[value]": "1",
  }, identifier, fetcher);
  if (result.identifier !== identifier || result.livemode === true) throw new Error("Stripe did not return the expected test event identifier.");
  return result.identifier;
}

export async function getTestPreview(env, fetcher = fetch) {
  const cfg = sandboxConfig(env);
  const result = await stripePost(cfg, "/v1/invoices/create_preview", { customer: cfg.customer, subscription: cfg.subscription }, null, fetcher);
  if (result.livemode !== false || result.customer !== cfg.customer) throw new Error("Stripe did not return a preview for the configured test customer.");
  const line = (result.lines?.data || []).find(l => (l.pricing?.price_details?.price || l.price?.id) === cfg.price);
  if (!line || !/^[a-z]{3}$/.test(result.currency || "") || !Number.isFinite(line.amount) || !Number.isFinite(result.total)) throw new Error("Stripe did not return the configured test price and totals in the preview.");
  return { amount: line.amount, quantity: line.quantity ?? 0,
    total: result.total, currency: result.currency, previewId: result.id };
}
