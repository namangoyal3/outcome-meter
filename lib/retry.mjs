export function classifyError(err) {
  const status = err?.status || err?.statusCode;
  if (status === 429) return "transient";
  if (status >= 500 && status <= 599) return "transient";
  if (status === 400 || status === 402 || status === 403 || status === 404 || status === 409) return "permanent";
  if (/ECONNRESET|ETIMEDOUT|ENOTFOUND|fetch failed|network/i.test(String(err?.message || ""))) return "transient";
  return status ? "permanent" : "transient";
}

export async function withRetry(fn, { attempts = 3, baseMs = 20, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      return { ok: true, value: await fn(i), attempts: i };
    } catch (err) {
      lastErr = err;
      if (classifyError(err) === "permanent") return { ok: false, error: err, attempts: i, permanent: true };
      if (i < attempts) await sleep(baseMs * 2 ** (i - 1));
    }
  }
  return { ok: false, error: lastErr, attempts };
}
