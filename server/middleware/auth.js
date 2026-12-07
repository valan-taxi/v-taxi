import { ADMIN_ROLES } from "../config/constants.js";
import { getDb } from "../db/database.js";
import { sha256 } from "../utils/security.js";
import { nowIso } from "../utils/time.js";

export const SESSION_COOKIE_NAME = "vtaxi_admin_sid";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function parseAdminUser(row) {
  if (!row) return null;
  let assignedDistricts = [];
  try {
    assignedDistricts = JSON.parse(row.assigned_districts || "[]");
    if (!Array.isArray(assignedDistricts)) assignedDistricts = [];
  } catch {
    assignedDistricts = [];
  }
  let notificationPreferences = {
    enquiries: true,
    partners: true,
    drivers: true,
    contacts: true,
    followUps: true,
  };
  try {
    const parsed = JSON.parse(row.notification_preferences || "{}");
    notificationPreferences = { ...notificationPreferences, ...parsed };
  } catch {
    // keep defaults
  }
  return {
    id: row.id,
    user_code: row.user_code,
    full_name: row.full_name,
    email: row.email,
    mobile: row.mobile,
    role: row.role,
    assigned_districts: assignedDistricts,
    status: row.status,
    notification_preferences: notificationPreferences,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function requireAuth(req, res, next) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== "string") {
      return res.status(401).json({ error: "Authentication required" });
    }

    const db = getDb();
    const tokenHash = sha256(rawToken);
    const now = nowIso();

    const session = db
      .prepare(
        `SELECT s.id AS session_id, s.csrf_token, s.expires_at, u.*
         FROM admin_sessions s
         JOIN admin_users u ON u.id = s.admin_user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash);

    if (!session) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    if (session.expires_at <= now) {
      db.prepare("DELETE FROM admin_sessions WHERE id = ?").run(session.session_id);
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }

    if (session.status !== "active") {
      db.prepare("DELETE FROM admin_sessions WHERE admin_user_id = ?").run(session.id);
      return res.status(403).json({ error: "Your admin account is not active." });
    }

    if (!SAFE_METHODS.has(req.method)) {
      const csrfHeader = req.headers["x-csrf-token"];
      if (!csrfHeader || csrfHeader !== session.csrf_token) {
        return res.status(403).json({ error: "Invalid security token (CSRF)" });
      }
    }

    req.adminUser = parseAdminUser(session);
    req.session = {
      id: session.session_id,
      csrfToken: session.csrf_token,
      expiresAt: session.expires_at,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.adminUser) {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (!allowedRoles.includes(req.adminUser.role)) {
      return res.status(403).json({ error: "You do not have permission to perform this action." });
    }
    next();
  };
}

/**
 * Builds SQL scope clause restricting rows by RBAC role and assigned districts/staff.
 */
export function buildRecordScope(user, alias = "", { includeDistrictForStaff = false } = {}) {
  const prefix = alias ? `${alias}.` : "";

  if (user.role === ADMIN_ROLES.SUPER_ADMIN) {
    return { clause: "1=1", params: [] };
  }

  if (user.role === ADMIN_ROLES.BRANCH_ADMIN) {
    if (!user.assigned_districts.length) {
      return { clause: "1=0", params: [] };
    }
    const placeholders = user.assigned_districts.map(() => "?").join(", ");
    return {
      clause: `${prefix}district IN (${placeholders})`,
      params: [...user.assigned_districts],
    };
  }

  // Staff
  if (includeDistrictForStaff && user.assigned_districts.length) {
    const placeholders = user.assigned_districts.map(() => "?").join(", ");
    return {
      clause: `(${prefix}assigned_staff_id = ? OR (${prefix}assigned_staff_id IS NULL AND ${prefix}district IN (${placeholders})))`,
      params: [user.id, ...user.assigned_districts],
    };
  }

  return {
    clause: `${prefix}assigned_staff_id = ?`,
    params: [user.id],
  };
}

export function canAccessRecord(user, record, { allowFollowUpCreator = false } = {}) {
  if (!user || !record) return false;
  if (user.role === ADMIN_ROLES.SUPER_ADMIN) return true;
  if (user.role === ADMIN_ROLES.BRANCH_ADMIN) {
    return Boolean(record.district && user.assigned_districts.includes(record.district));
  }
  if (record.assigned_staff_id === user.id) return true;
  if (allowFollowUpCreator && record.created_by === user.id) return true;
  return false;
}
