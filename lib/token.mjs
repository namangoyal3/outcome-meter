import { hmac, safeEqual } from "./util.mjs";
export const SECRET = process.env.SESSION_SECRET || "dev-only-secret-change-me-0123456789";
export function makeEvidenceToken(id, ttlSeconds = 30 * 24 * 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return { t: hmac(SECRET, `${id}.${exp}`), e: String(exp) };
}
export function checkEvidenceToken(id, t, e) {
  if (!t || !e) return false;
  if (Number(e) < Math.floor(Date.now() / 1000)) return false;
  return safeEqual(t, hmac(SECRET, `${id}.${e}`));
}
