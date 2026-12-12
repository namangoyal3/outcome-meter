import crypto from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function ulid() {
  let t = Date.now();
  let time = "";
  for (let i = 0; i < 10; i++) { time = ALPHABET[t % 32] + time; t = Math.floor(t / 32); }
  const rand = crypto.randomBytes(16).toString("hex").toUpperCase().slice(0, 16)
    .split("").map(c => ALPHABET[parseInt(c, 16) * 2 % 32]).join("");
  return time + rand;
}

export const sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");

export function canonicalJson(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return "[" + obj.map(canonicalJson).join(",") + "]";
  const keys = Object.keys(obj).sort();
  return "{" + keys.map(k => JSON.stringify(k) + ":" + canonicalJson(obj[k])).join(",") + "}";
}

export function hmac(secret, data) {
  return crypto.createHmac("sha256", secret).update(data, "utf8").digest("hex");
}

export function safeEqual(a, b) {
  const ab = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function moneyMinor(minor, currency = "usd") {
  const n = Number(minor || 0) / 100;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(n);
}
export function moneyPrecise(micros, currency = "usd") {
  const n = Number(micros || 0) / 1e6;
  const digits = n !== 0 && Math.abs(n) < 1 ? 4 : 2;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}
export function moneyMicros(micros, currency = "usd") {
  const n = Number(micros || 0) / 1e6;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(n);
}

export function excerpt(s, n = 280) {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1) + "…";
}
