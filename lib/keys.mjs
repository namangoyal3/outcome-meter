/**
 * Key handling for the public audit. Two rules, both enforceable in code:
 * only restricted keys, and prove the key cannot write before reading anything.
 */
export function classifyKey(key) {
  const k = String(key || "").trim();
  if (!k) return { ok: false, code: "empty", message: "Paste a restricted key with read access to invoices, customers and subscriptions." };
  if (k.startsWith("sk_live_") || k.startsWith("sk_test_"))
    return { ok: false, code: "secret_key", message: "Use a restricted key with read-only access. Secret keys are refused." };
  if (k.startsWith("rk_test_")) return { ok: true, mode: "test", warning: null };
  if (k.startsWith("rk_live_"))
    return { ok: true, mode: "live", warning: "This is a live key. The scan only reads, and you should revoke it in Stripe when you are done." };
  return { ok: false, code: "unknown", message: "That does not look like a Stripe key. Restricted keys start with rk_test_ or rk_live_." };
}

/**
 * Prove the key cannot write without creating anything. We send an intentionally
 * invalid create (an invalid email). Stripe validates the body only after
 * authorising the request, so 403 means no write permission and 400 means the
 * key can write and rejected our bad payload, so nothing was created either way.
 */
export async function probeReadOnly(key, fetchImpl = fetch) {
  try {
    const res = await fetchImpl("https://api.stripe.com/v1/customers", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" },
      body: "email=not-an-email",
    });
    if (res.status === 403) return { readOnly: true };
    if (res.status === 400) return { readOnly: false, reason: "The key can create objects." };
    if (res.status === 401) return { readOnly: false, invalid: true, reason: "Stripe rejected the key." };
    return { readOnly: false, unknown: true, reason: "Unexpected probe response " + res.status };
  } catch (e) {
    return { readOnly: false, unknown: true, reason: "Probe failed: " + e.message };
  }
}
