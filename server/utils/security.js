import crypto from "node:crypto";

/**
 * Password hashing using Node's built-in scrypt with 16-byte salt.
 * Format: scrypt$<saltHex>$<hashHex>
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

export function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

/**
 * Normalizes an Indian mobile number (strips spaces, dashes, +91, leading 0).
 */
export function normalizeMobile(value = "") {
  const digits = String(value).replace(/[\s\-().]/g, "");
  return digits.replace(/^(\+?91|0)(?=\d{10}$)/, "");
}

export function isValidIndianMobile(value = "") {
  return /^[6-9]\d{9}$/.test(normalizeMobile(value));
}

export function isValidEmail(value = "") {
  const t = String(value).trim();
  if (!t) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t);
}

/**
 * Sanitizes plain-text user input: trims, strips control characters and
 * normalizes excessive whitespace without mangling legitimate punctuation.
 */
export function cleanText(value, maxLen = 500) {
  if (value == null) return "";
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function cleanOptionalText(value, maxLen = 500) {
  const cleaned = cleanText(value, maxLen);
  return cleaned || null;
}

/**
 * Escapes CSV cell values safely and defends against CSV formula injection.
 */
export function csvEscape(value) {
  let str = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
