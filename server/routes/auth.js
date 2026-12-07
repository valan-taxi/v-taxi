import { Router } from "express";
import { getDb } from "../db/database.js";
import {
  getClientIp,
  parseAdminUser,
  requireAuth,
  SESSION_COOKIE_NAME,
} from "../middleware/auth.js";
import {
  checkLoginRateLimit,
  clearFailedLogin,
  recordFailedLogin,
} from "../middleware/rateLimit.js";
import { logActivity } from "../services/audit.js";
import {
  cleanText,
  generateToken,
  hashPassword,
  isValidEmail,
  isValidIndianMobile,
  normalizeMobile,
  sha256,
  verifyPassword,
} from "../utils/security.js";
import { nowIso } from "../utils/time.js";

const router = Router();
const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 12);

function cookieOptions(expiresDate) {
  const isProd = process.env.NODE_ENV === "production";
  const forceSecure = process.env.COOKIE_SECURE === "true";
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: (isProd && process.env.COOKIE_SECURE !== "false") || forceSecure,
    path: "/",
    expires: expiresDate,
  };
}

router.post("/login", (req, res, next) => {
  try {
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const password = String(req.body?.password || "");
    const ip = getClientIp(req);

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: "Please enter a valid email and password." });
    }

    const ipLimit = checkLoginRateLimit(`ip:${ip}`, 25);
    if (ipLimit.blocked) {
      return res.status(429).json({ error: ipLimit.message });
    }
    const emailLimit = checkLoginRateLimit(`email:${email}`, 5);
    if (emailLimit.blocked) {
      return res.status(429).json({ error: emailLimit.message });
    }

    const db = getDb();
    const userRow = db
      .prepare("SELECT * FROM admin_users WHERE email = ? COLLATE NOCASE")
      .get(email);

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      recordFailedLogin(`ip:${ip}`, 25);
      recordFailedLogin(`email:${email}`, 5);
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (userRow.status !== "active") {
      return res.status(403).json({
        error: "Your account is currently disabled. Contact a Super Admin.",
      });
    }

    clearFailedLogin(`ip:${ip}`);
    clearFailedLogin(`email:${email}`);

    const rawToken = generateToken(32);
    const csrfToken = generateToken(24);
    const tokenHash = sha256(rawToken);
    const now = nowIso();
    const expiresDate = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000);
    const expiresAt = expiresDate.toISOString();

    db.prepare(
      `INSERT INTO admin_sessions (admin_user_id, token_hash, csrf_token, ip_address, user_agent, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userRow.id,
      tokenHash,
      csrfToken,
      ip,
      cleanText(req.headers["user-agent"] || "", 250),
      expiresAt,
      now
    );

    db.prepare("UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(
      now,
      now,
      userRow.id
    );

    const parsedUser = parseAdminUser({ ...userRow, last_login_at: now });

    logActivity(db, {
      adminUser: parsedUser,
      action: "Login",
      module: "auth",
      recordId: parsedUser.id,
      recordCode: parsedUser.user_code,
      details: "Admin portal sign-in",
      ipAddress: ip,
    });

    res.cookie(SESSION_COOKIE_NAME, rawToken, cookieOptions(expiresDate));
    return res.json({
      user: parsedUser,
      csrfToken,
      expiresAt,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    db.prepare("DELETE FROM admin_sessions WHERE id = ?").run(req.session.id);

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Logout",
      module: "auth",
      recordId: req.adminUser.id,
      recordCode: req.adminUser.user_code,
      details: "Admin portal sign-out",
      ipAddress: getClientIp(req),
    });

    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    return res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({
    user: req.adminUser,
    csrfToken: req.session.csrfToken,
    expiresAt: req.session.expiresAt,
  });
});

router.patch("/profile", requireAuth, (req, res, next) => {
  try {
    const fullName = cleanText(req.body?.full_name, 120);
    const mobile = normalizeMobile(req.body?.mobile || "");
    const prefs = req.body?.notification_preferences;

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: "Please enter a valid full name." });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number." });
    }

    const nextPrefs = {
      ...req.adminUser.notification_preferences,
      ...(prefs && typeof prefs === "object"
        ? {
            enquiries: Boolean(prefs.enquiries),
            partners: Boolean(prefs.partners),
            drivers: Boolean(prefs.drivers),
            contacts: Boolean(prefs.contacts),
            followUps: Boolean(prefs.followUps),
          }
        : {}),
    };

    const db = getDb();
    const now = nowIso();
    db.prepare(
      `UPDATE admin_users
       SET full_name = ?, mobile = ?, notification_preferences = ?, updated_at = ?
       WHERE id = ?`
    ).run(fullName, mobile, JSON.stringify(nextPrefs), now, req.adminUser.id);

    const updated = parseAdminUser(
      db.prepare("SELECT * FROM admin_users WHERE id = ?").get(req.adminUser.id)
    );

    logActivity(db, {
      adminUser: updated,
      action: "Profile Updated",
      module: "settings",
      recordId: updated.id,
      recordCode: updated.user_code,
      ipAddress: getClientIp(req),
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/change-password", requireAuth, (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    if (!currentPassword || newPassword.length < 8) {
      return res.status(400).json({
        error: "Current password is required and new password must be at least 8 characters.",
      });
    }

    const db = getDb();
    const userRow = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(req.adminUser.id);
    if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }

    const now = nowIso();
    db.prepare("UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      hashPassword(newPassword),
      now,
      req.adminUser.id
    );

    // Invalidate other sessions for safety
    db.prepare("DELETE FROM admin_sessions WHERE admin_user_id = ? AND id != ?").run(
      req.adminUser.id,
      req.session.id
    );

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Password Changed",
      module: "auth",
      recordId: req.adminUser.id,
      recordCode: req.adminUser.user_code,
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, message: "Password updated successfully." });
  } catch (err) {
    next(err);
  }
});

export default router;
