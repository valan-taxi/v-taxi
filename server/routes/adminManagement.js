import { Router } from "express";
import { getDb } from "../db/database.js";
import { ADMIN_ROLES, normalizeDistrict } from "../config/constants.js";
import {
  getClientIp,
  parseAdminUser,
  requireAuth,
  requireRole,
} from "../middleware/auth.js";
import { logActivity } from "../services/audit.js";
import {
  cleanOptionalText,
  cleanText,
  hashPassword,
  isValidEmail,
  isValidIndianMobile,
  normalizeMobile,
} from "../utils/security.js";
import { istDayBoundsUtc, nowIso, toIstDateString } from "../utils/time.js";

const router = Router();

/* ================================================================== */
/*  ADMIN USERS & RBAC MANAGEMENT                                      */
/* ================================================================== */
router.get(
  "/users",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.BRANCH_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const rows = db
        .prepare("SELECT * FROM admin_users ORDER BY created_at DESC")
        .all()
        .map(parseAdminUser);

      const user = req.adminUser;
      const filtered =
        user.role === ADMIN_ROLES.SUPER_ADMIN
          ? rows
          : rows.filter(
              (u) =>
                u.role === ADMIN_ROLES.STAFF &&
                u.assigned_districts.some((d) => user.assigned_districts.includes(d))
            );

      res.json({ users: filtered });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/users",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.BRANCH_ADMIN),
  (req, res, next) => {
    try {
      const body = req.body || {};
      const fullName = cleanText(body.full_name, 120);
      const email = cleanText(body.email, 160).toLowerCase();
      const mobile = normalizeMobile(body.mobile || "");
      const password = String(body.password || "");
      const role = cleanText(body.role, 30);
      const status = ["active", "inactive", "suspended"].includes(body.status)
        ? body.status
        : "active";
      let assignedDistricts = Array.isArray(body.assigned_districts)
        ? body.assigned_districts.map(normalizeDistrict).filter(Boolean)
        : [];

      if (req.adminUser.role === ADMIN_ROLES.BRANCH_ADMIN) {
        if (role !== ADMIN_ROLES.STAFF) {
          return res.status(403).json({ error: "Branch Admins can only create Staff accounts." });
        }
        assignedDistricts = assignedDistricts.filter((d) =>
          req.adminUser.assigned_districts.includes(d)
        );
        if (!assignedDistricts.length) {
          assignedDistricts = [...req.adminUser.assigned_districts];
        }
      }

      if (!fullName || fullName.length < 2) {
        return res.status(400).json({ error: "Full name is required." });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: "Valid email address is required." });
      }
      if (!isValidIndianMobile(mobile)) {
        return res.status(400).json({ error: "Valid 10-digit Indian mobile number is required." });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: "Password must be at least 8 characters." });
      }
      if (!Object.values(ADMIN_ROLES).includes(role)) {
        return res.status(400).json({ error: "Invalid admin role." });
      }
      if (role === ADMIN_ROLES.BRANCH_ADMIN && !assignedDistricts.length) {
        return res.status(400).json({ error: "Branch Admins must have at least one assigned district." });
      }

      const db = getDb();
      const existing = db
        .prepare("SELECT id FROM admin_users WHERE email = ? COLLATE NOCASE")
        .get(email);
      if (existing) {
        return res.status(409).json({ error: "An admin user with this email already exists." });
      }

      const lastRow = db.prepare("SELECT id FROM admin_users ORDER BY id DESC LIMIT 1").get();
      const nextNum = (lastRow?.id || 0) + 1;
      const userCode = `ADM-${String(nextNum).padStart(4, "0")}`;
      const now = nowIso();

      const info = db
        .prepare(
          `INSERT INTO admin_users (
            user_code, full_name, email, mobile, password_hash, role,
            assigned_districts, status, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          userCode,
          fullName,
          email,
          mobile,
          hashPassword(password),
          role,
          JSON.stringify(assignedDistricts),
          status,
          req.adminUser.id,
          now,
          now
        );

      const newId = Number(info.lastInsertRowid);
      const created = parseAdminUser(
        db.prepare("SELECT * FROM admin_users WHERE id = ?").get(newId)
      );

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Admin User Created",
        module: "users",
        recordId: newId,
        recordCode: userCode,
        details: `Created ${role}: ${email}`,
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ user: created });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/users/:id",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.BRANCH_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existingRow = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(id);
      if (!existingRow) return res.status(404).json({ error: "Admin user not found." });
      const existing = parseAdminUser(existingRow);

      if (req.adminUser.role === ADMIN_ROLES.BRANCH_ADMIN) {
        const sharesDistrict = existing.assigned_districts.some((d) =>
          req.adminUser.assigned_districts.includes(d)
        );
        if (existing.role !== ADMIN_ROLES.STAFF || !sharesDistrict) {
          return res.status(403).json({ error: "You can only manage Staff in your assigned districts." });
        }
      }

      const body = req.body || {};
      const fullName = body.full_name !== undefined ? cleanText(body.full_name, 120) : existing.full_name;
      const mobile = body.mobile !== undefined ? normalizeMobile(body.mobile) : existing.mobile;
      const status = ["active", "inactive", "suspended"].includes(body.status)
        ? body.status
        : existing.status;

      let role = existing.role;
      if (body.role && req.adminUser.role === ADMIN_ROLES.SUPER_ADMIN) {
        if (!Object.values(ADMIN_ROLES).includes(body.role)) {
          return res.status(400).json({ error: "Invalid role." });
        }
        role = body.role;
      }

      if (id === req.adminUser.id && status !== "active") {
        return res.status(400).json({ error: "You cannot deactivate your own active session account." });
      }

      let assignedDistricts = existing.assigned_districts;
      if (Array.isArray(body.assigned_districts)) {
        assignedDistricts = body.assigned_districts.map(normalizeDistrict).filter(Boolean);
        if (req.adminUser.role === ADMIN_ROLES.BRANCH_ADMIN) {
          assignedDistricts = assignedDistricts.filter((d) =>
            req.adminUser.assigned_districts.includes(d)
          );
        }
      }

      if (!fullName || !isValidIndianMobile(mobile)) {
        return res.status(400).json({ error: "Valid name and 10-digit mobile number are required." });
      }

      const now = nowIso();
      db.prepare(
        `UPDATE admin_users SET
          full_name = ?, mobile = ?, role = ?, assigned_districts = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(fullName, mobile, role, JSON.stringify(assignedDistricts), status, now, id);

      if (body.new_password && String(body.new_password).length >= 8) {
        db.prepare("UPDATE admin_users SET password_hash = ? WHERE id = ?").run(
          hashPassword(String(body.new_password)),
          id
        );
      }

      if (status !== "active") {
        db.prepare("DELETE FROM admin_sessions WHERE admin_user_id = ?").run(id);
      }

      const updated = parseAdminUser(
        db.prepare("SELECT * FROM admin_users WHERE id = ?").get(id)
      );

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Admin User Updated",
        module: "users",
        recordId: id,
        recordCode: existing.user_code,
        previousStatus: existing.status !== status ? existing.status : null,
        newStatus: existing.status !== status ? status : null,
        details: `Updated ${updated.email} (${updated.role})`,
        ipAddress: getClientIp(req),
      });

      res.json({ user: updated });
    } catch (err) {
      next(err);
    }
  }
);

/* ================================================================== */
/*  NOTIFICATIONS                                                      */
/* ================================================================== */
router.get("/notifications", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const user = req.adminUser;
    const todayIst = toIstDateString(new Date());

    // Ensure today's/overdue follow-ups generate timely reminders (once per follow-up per day)
    const dueFollowUps = db
      .prepare(
        `SELECT f.* FROM follow_ups f
         WHERE f.status NOT IN ('Completed', 'Cancelled', 'Rescheduled')
           AND f.follow_up_date <= ?
         LIMIT 25`
      )
      .all(todayIst);

    const checkRecentNotif = db.prepare(
      `SELECT id FROM notifications
       WHERE module = 'follow_up' AND record_id = ? AND type = ? AND created_at >= ?
       LIMIT 1`
    );
    const insertNotif = db.prepare(
      `INSERT INTO notifications (
        recipient_user_id, district, type, title, message, module, record_id, record_code, created_at
      ) VALUES (?, ?, ?, ?, ?, 'follow_up', ?, ?, ?)`
    );
    const { startIso: todayStart } = istDayBoundsUtc(todayIst);
    const now = nowIso();

    for (const fu of dueFollowUps) {
      const type = fu.follow_up_date < todayIst ? "follow_up_overdue" : "follow_up_due";
      const already = checkRecentNotif.get(fu.id, type, todayStart);
      if (!already) {
        insertNotif.run(
          fu.assigned_staff_id || null,
          fu.district || null,
          type,
          type === "follow_up_overdue"
            ? `Overdue Follow-up (${fu.follow_up_code})`
            : `Follow-up Due Today (${fu.follow_up_code})`,
          `${fu.contact_name} (${fu.related_code}) — scheduled for ${fu.follow_up_date}`,
          fu.id,
          fu.follow_up_code,
          now
        );
      }
    }

    let whereClause = "1=1";
    const params = [user.id];

    if (user.role === ADMIN_ROLES.BRANCH_ADMIN) {
      if (user.assigned_districts.length) {
        const ph = user.assigned_districts.map(() => "?").join(", ");
        whereClause = `(n.recipient_user_id = ? OR (n.recipient_user_id IS NULL AND (n.district IN (${ph}) OR n.district IS NULL)))`;
        params.push(user.id, ...user.assigned_districts);
      } else {
        whereClause = "n.recipient_user_id = ?";
        params.push(user.id);
      }
    } else if (user.role === ADMIN_ROLES.STAFF) {
      whereClause = "n.recipient_user_id = ?";
      params.push(user.id);
    }

    const items = db
      .prepare(
        `SELECT n.*, CASE WHEN nr.notification_id IS NOT NULL THEN 1 ELSE 0 END AS is_read
         FROM notifications n
         LEFT JOIN notification_reads nr
           ON nr.notification_id = n.id AND nr.admin_user_id = ?
         WHERE ${whereClause}
         ORDER BY n.created_at DESC
         LIMIT 40`
      )
      .all(...params);

    const unreadCount = items.filter((n) => !n.is_read).length;

    res.json({
      notifications: items,
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/notifications/:id/read", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    db.prepare(
      `INSERT OR IGNORE INTO notification_reads (notification_id, admin_user_id, read_at)
       VALUES (?, ?, ?)`
    ).run(id, req.adminUser.id, nowIso());
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post("/notifications/read-all", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const user = req.adminUser;
    const now = nowIso();
    const ids = db.prepare("SELECT id FROM notifications ORDER BY id DESC LIMIT 200").all();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO notification_reads (notification_id, admin_user_id, read_at)
       VALUES (?, ?, ?)`
    );
    db.exec("BEGIN");
    try {
      for (const row of ids) {
        stmt.run(row.id, user.id, now);
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

/* ================================================================== */
/*  SETTINGS & MASTER LISTS                                            */
/* ================================================================== */
router.get("/settings", requireAuth, (req, res) => {
  const db = getDb();
  const rows = db.prepare("SELECT key, value, updated_at FROM settings").all();
  const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const districts = db
    .prepare("SELECT * FROM districts ORDER BY sort_order ASC, name ASC")
    .all();
  const vehicleCategories = db
    .prepare("SELECT * FROM vehicle_categories ORDER BY sort_order ASC, id ASC")
    .all();
  const serviceTypes = db
    .prepare("SELECT * FROM service_types ORDER BY sort_order ASC, id ASC")
    .all();

  res.json({ settings, districts, vehicleCategories, serviceTypes });
});

router.patch(
  "/settings",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const body = req.body || {};
      const allowedKeys = [
        "company_name",
        "company_tagline",
        "company_logo",
        "corporate_office_address",
        "contact_number",
        "whatsapp_number",
        "email_address",
      ];
      const now = nowIso();
      const upsert = db.prepare(
        `INSERT INTO settings (key, value, updated_by, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      );

      for (const key of allowedKeys) {
        if (body[key] !== undefined) {
          upsert.run(key, cleanText(body[key], 300), req.adminUser.id, now);
        }
      }

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Settings Changes",
        module: "settings",
        details: "Updated company settings",
        ipAddress: getClientIp(req),
      });

      const rows = db.prepare("SELECT key, value FROM settings").all();
      res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/settings/districts/:id",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existing = db.prepare("SELECT * FROM districts WHERE id = ?").get(id);
      if (!existing) return res.status(404).json({ error: "District not found." });

      const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
      const streetAddress =
        req.body?.street_address !== undefined
          ? cleanText(req.body.street_address, 300)
          : existing.street_address;

      db.prepare(
        "UPDATE districts SET is_active = ?, street_address = ?, updated_at = ? WHERE id = ?"
      ).run(isActive, streetAddress, nowIso(), id);

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Settings Changes",
        module: "districts",
        recordId: id,
        recordCode: existing.code,
        details: `Updated district ${existing.name}`,
        ipAddress: getClientIp(req),
      });

      res.json({ district: db.prepare("SELECT * FROM districts WHERE id = ?").get(id) });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/settings/vehicle-categories",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const name = cleanText(req.body?.name, 80);
      const capacity = cleanText(req.body?.capacity || "", 80);
      if (!name) return res.status(400).json({ error: "Vehicle category name is required." });
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const db = getDb();
      const now = nowIso();
      const info = db
        .prepare(
          `INSERT INTO vehicle_categories (name, slug, capacity, is_active, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, 1, 99, ?, ?)`
        )
        .run(name, slug, capacity, now, now);

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Settings Changes",
        module: "vehicle_categories",
        recordId: Number(info.lastInsertRowid),
        details: `Added vehicle category: ${name}`,
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        vehicleCategory: db
          .prepare("SELECT * FROM vehicle_categories WHERE id = ?")
          .get(Number(info.lastInsertRowid)),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/settings/vehicle-categories/:id",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existing = db.prepare("SELECT * FROM vehicle_categories WHERE id = ?").get(id);
      if (!existing) return res.status(404).json({ error: "Vehicle category not found." });

      const name = req.body?.name !== undefined ? cleanText(req.body.name, 80) : existing.name;
      const capacity = req.body?.capacity !== undefined ? cleanText(req.body.capacity, 80) : existing.capacity;
      const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

      db.prepare(
        "UPDATE vehicle_categories SET name = ?, capacity = ?, is_active = ?, updated_at = ? WHERE id = ?"
      ).run(name, capacity, isActive, nowIso(), id);

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Settings Changes",
        module: "vehicle_categories",
        recordId: id,
        details: `Updated vehicle category: ${name}`,
        ipAddress: getClientIp(req),
      });

      res.json({ vehicleCategory: db.prepare("SELECT * FROM vehicle_categories WHERE id = ?").get(id) });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/settings/service-types",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const name = cleanText(req.body?.name, 80);
      if (!name) return res.status(400).json({ error: "Service type name is required." });
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const db = getDb();
      const now = nowIso();
      const info = db
        .prepare(
          `INSERT INTO service_types (name, slug, is_active, sort_order, created_at, updated_at)
           VALUES (?, ?, 1, 99, ?, ?)`
        )
        .run(name, slug, now, now);

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Settings Changes",
        module: "service_types",
        recordId: Number(info.lastInsertRowid),
        details: `Added service type: ${name}`,
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        serviceType: db
          .prepare("SELECT * FROM service_types WHERE id = ?")
          .get(Number(info.lastInsertRowid)),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  "/settings/service-types/:id",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existing = db.prepare("SELECT * FROM service_types WHERE id = ?").get(id);
      if (!existing) return res.status(404).json({ error: "Service type not found." });

      const name = req.body?.name !== undefined ? cleanText(req.body.name, 80) : existing.name;
      const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;

      db.prepare(
        "UPDATE service_types SET name = ?, is_active = ?, updated_at = ? WHERE id = ?"
      ).run(name, isActive, nowIso(), id);

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Settings Changes",
        module: "service_types",
        recordId: id,
        details: `Updated service type: ${name}`,
        ipAddress: getClientIp(req),
      });

      res.json({ serviceType: db.prepare("SELECT * FROM service_types WHERE id = ?").get(id) });
    } catch (err) {
      next(err);
    }
  }
);

/* ================================================================== */
/*  ACTIVITY LOGS (Read-only, immutable audit trail)                   */
/* ================================================================== */
router.get(
  "/activity-logs",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.BRANCH_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const user = req.adminUser;
      const where = [];
      const params = [];

      if (user.role === ADMIN_ROLES.BRANCH_ADMIN) {
        where.push("admin_user_id = ?");
        params.push(user.id);
      }

      if (req.query.module && req.query.module !== "all") {
        where.push("module = ?");
        params.push(req.query.module);
      }
      if (req.query.action && req.query.action !== "all") {
        where.push("action = ?");
        params.push(req.query.action);
      }
      if (req.query.from && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)) {
        where.push("created_at >= ?");
        params.push(istDayBoundsUtc(req.query.from).startIso);
      }
      if (req.query.to && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)) {
        where.push("created_at <= ?");
        params.push(istDayBoundsUtc(req.query.to).endIso);
      }

      const search = cleanText(req.query.search || "", 120);
      if (search) {
        const like = `%${search}%`;
        where.push("(admin_name LIKE ? OR action LIKE ? OR module LIKE ? OR record_code LIKE ? OR details LIKE ?)");
        params.push(like, like, like, like, like);
      }

      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 30));
      const offset = (page - 1) * pageSize;

      const total = db
        .prepare(`SELECT COUNT(*) AS c FROM activity_logs ${whereSql}`)
        .get(...params).c;

      const items = db
        .prepare(
          `SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
        )
        .all(...params, pageSize, offset);

      res.json({
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
