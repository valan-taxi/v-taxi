import { getDb } from "../db/database.js";
import { getClientIp } from "./auth.js";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export function checkLoginRateLimit(identifier, _maxAttempts = 5) {
  const db = getDb();
  const now = Date.now();
  const row = db
    .prepare("SELECT * FROM login_attempts WHERE attempt_key = ?")
    .get(identifier);

  if (!row) return { blocked: false };

  if (row.locked_until && row.locked_until > now) {
    const retryAfterSec = Math.ceil((row.locked_until - now) / 1000);
    return {
      blocked: true,
      retryAfterSec,
      message: `Too many failed login attempts. Try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
    };
  }

  if (now - row.first_attempt_at > LOGIN_WINDOW_MS) {
    db.prepare("DELETE FROM login_attempts WHERE attempt_key = ?").run(identifier);
    return { blocked: false };
  }

  return { blocked: false };
}

export function recordFailedLogin(identifier, maxAttempts = 5) {
  const db = getDb();
  const now = Date.now();
  const row = db
    .prepare("SELECT * FROM login_attempts WHERE attempt_key = ?")
    .get(identifier);

  if (!row || now - row.first_attempt_at > LOGIN_WINDOW_MS) {
    db.prepare(
      `INSERT INTO login_attempts (attempt_key, attempts, first_attempt_at, locked_until)
       VALUES (?, 1, ?, NULL)
       ON CONFLICT(attempt_key) DO UPDATE SET attempts = 1, first_attempt_at = ?, locked_until = NULL`
    ).run(identifier, now, now);
    return;
  }

  const nextAttempts = row.attempts + 1;
  const lockedUntil = nextAttempts >= maxAttempts ? now + LOCK_DURATION_MS : null;
  db.prepare(
    "UPDATE login_attempts SET attempts = ?, locked_until = ? WHERE attempt_key = ?"
  ).run(nextAttempts, lockedUntil, identifier);
}

export function clearFailedLogin(identifier) {
  const db = getDb();
  db.prepare("DELETE FROM login_attempts WHERE attempt_key = ?").run(identifier);
}

// Public form rate limiting (in-memory sliding window per IP)
const publicBuckets = new Map();

export function publicFormRateLimit({ maxRequests = 15, windowMs = 10 * 60 * 1000 } = {}) {
  return (req, res, next) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const list = (publicBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxRequests) {
      return res.status(429).json({
        error: "Too many submissions received. Please wait a few minutes or call 07358 233550.",
      });
    }
    list.push(now);
    publicBuckets.set(ip, list);
    next();
  };
}
