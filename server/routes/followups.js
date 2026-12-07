import { Router } from "express";
import { getDb, generateRecordCode } from "../db/database.js";
import {
  ADMIN_ROLES,
  COMMUNICATION_METHODS,
  FOLLOW_UP_CATEGORIES,
  FOLLOW_UP_PRIORITIES,
  FOLLOW_UP_STATUSES,
} from "../config/constants.js";
import {
  buildRecordScope,
  canAccessRecord,
  getClientIp,
  requireAuth,
  requireRole,
} from "../middleware/auth.js";
import {
  createNotification,
  logActivity,
  recordStatusChange,
} from "../services/audit.js";
import {
  cleanOptionalText,
  cleanText,
  csvEscape,
  isValidIndianMobile,
  normalizeMobile,
} from "../utils/security.js";
import {
  computeFollowUpStatus,
  formatIstDateTime,
  nowIso,
  toIstDateString,
} from "../utils/time.js";

const router = Router();

const CATEGORY_TABLE_MAP = {
  "Customer Enquiry": { table: "customer_enquiries", codeCol: "enquiry_code", nameCol: "customer_name" },
  "Fleet Partner": { table: "partner_applications", codeCol: "application_code", nameCol: "applicant_name" },
  "Driver Application": { table: "driver_applications", codeCol: "application_code", nameCol: "full_name" },
  "General Contact": { table: "contact_submissions", codeCol: "submission_code", nameCol: "name" },
};

router.get("/", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const user = req.adminUser;
    const scope = buildRecordScope(user, "f");
    const where = [scope.clause];
    const params = [...scope.params];

    if (req.query.category && req.query.category !== "all") {
      where.push("f.category = ?");
      params.push(req.query.category);
    }
    if (req.query.priority && req.query.priority !== "all") {
      where.push("f.priority = ?");
      params.push(req.query.priority);
    }
    if (req.query.assignedStaff && req.query.assignedStaff !== "all") {
      where.push("f.assigned_staff_id = ?");
      params.push(Number(req.query.assignedStaff));
    }
    if (req.query.from && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)) {
      where.push("f.follow_up_date >= ?");
      params.push(req.query.from);
    }
    if (req.query.to && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)) {
      where.push("f.follow_up_date <= ?");
      params.push(req.query.to);
    }

    const search = cleanText(req.query.search || "", 120);
    if (search) {
      const like = `%${search}%`;
      where.push(
        "(f.follow_up_code LIKE ? OR f.related_code LIKE ? OR f.contact_name LIKE ? OR f.mobile LIKE ? OR f.remarks LIKE ?)"
      );
      params.push(like, like, like, like, like);
    }

    const rows = db
      .prepare(
        `SELECT f.*, u.full_name AS assigned_staff_name
         FROM follow_ups f
         LEFT JOIN admin_users u ON u.id = f.assigned_staff_id
         WHERE ${where.join(" AND ")}
         ORDER BY f.follow_up_date ASC, COALESCE(f.follow_up_time, '23:59') ASC, f.created_at DESC`
      )
      .all(...params)
      .map((r) => ({
        ...r,
        computed_status: computeFollowUpStatus(r.follow_up_date, r.status),
      }));

    // Summary counts across authorized scope
    const summary = {
      today: rows.filter((r) => r.computed_status === "Due Today").length,
      upcoming: rows.filter((r) => r.computed_status === "Upcoming").length,
      overdue: rows.filter((r) => r.computed_status === "Overdue").length,
      completed: rows.filter((r) => r.computed_status === "Completed").length,
      total: rows.length,
    };

    const view = req.query.view || "all";
    let filtered = rows;
    if (view === "today") {
      filtered = rows.filter((r) => r.computed_status === "Due Today");
    } else if (view === "upcoming") {
      filtered = rows.filter((r) => r.computed_status === "Upcoming");
    } else if (view === "overdue") {
      filtered = rows.filter((r) => r.computed_status === "Overdue");
    } else if (view === "completed") {
      filtered = rows.filter((r) => r.computed_status === "Completed");
    } else if (req.query.status && req.query.status !== "all") {
      filtered = rows.filter((r) => r.computed_status === req.query.status);
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(200, Math.max(5, Number(req.query.pageSize) || 25));
    const total = filtered.length;
    const items = filtered.slice((page - 1) * pageSize, page * pageSize);

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary,
      allForCalendar: req.query.includeCalendar === "1" ? rows : undefined,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/export", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const scope = buildRecordScope(req.adminUser, "f");
    const rows = db
      .prepare(
        `SELECT f.*, u.full_name AS assigned_staff_name
         FROM follow_ups f
         LEFT JOIN admin_users u ON u.id = f.assigned_staff_id
         WHERE ${scope.clause}
         ORDER BY f.follow_up_date DESC, f.created_at DESC
         LIMIT 5000`
      )
      .all(...scope.params);

    const headers = [
      "Follow-up ID", "Related Record ID", "Category", "Contact Name",
      "Mobile", "District", "Follow-up Date", "Follow-up Time",
      "Priority", "Method", "Assigned Staff", "Status",
      "Next Follow-up Date", "Remarks", "Created At (IST)"
    ];
    const lines = [
      headers.map(csvEscape).join(","),
      ...rows.map((r) =>
        [
          r.follow_up_code, r.related_code, r.category, r.contact_name,
          r.mobile, r.district || "", r.follow_up_date, r.follow_up_time || "",
          r.priority, r.communication_method, r.assigned_staff_name || "Unassigned",
          computeFollowUpStatus(r.follow_up_date, r.status),
          r.next_follow_up_date || "", r.remarks || "", formatIstDateTime(r.created_at),
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Data Export",
      module: "follow_up",
      details: `Exported ${rows.length} follow-up record(s)`,
      ipAddress: getClientIp(req),
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="vtaxi-follow-ups.csv"');
    res.send("\uFEFF" + lines.join("\r\n"));
  } catch (err) {
    next(err);
  }
});

router.post("/", requireAuth, (req, res, next) => {
  try {
    const body = req.body || {};
    const category = cleanText(body.category, 60);
    const relatedId = Number(body.related_id);
    const followUpDate = cleanText(body.follow_up_date, 20);
    const followUpTime = cleanOptionalText(body.follow_up_time, 20);
    const priority = FOLLOW_UP_PRIORITIES.includes(body.priority) ? body.priority : "Medium";
    const method = COMMUNICATION_METHODS.includes(body.communication_method)
      ? body.communication_method
      : "Phone Call";
    const remarks = cleanOptionalText(body.remarks, 2000);
    const nextFollowUpDate = cleanOptionalText(body.next_follow_up_date, 20);

    if (!FOLLOW_UP_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: "Invalid follow-up category." });
    }
    if (!Number.isInteger(relatedId) || relatedId <= 0) {
      return res.status(400).json({ error: "Please select a valid related record." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(followUpDate)) {
      return res.status(400).json({ error: "Valid follow-up date (YYYY-MM-DD) is required." });
    }

    const db = getDb();
    const meta = CATEGORY_TABLE_MAP[category];
    const related = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(relatedId);
    if (!related) {
      return res.status(404).json({ error: `Related ${category} record not found.` });
    }
    if (!canAccessRecord(req.adminUser, related)) {
      return res.status(403).json({ error: "You are not authorized to schedule a follow-up for this record." });
    }

    let assignedStaffId = body.assigned_staff_id
      ? Number(body.assigned_staff_id)
      : related.assigned_staff_id || req.adminUser.id;
    if (req.adminUser.role === ADMIN_ROLES.STAFF) {
      assignedStaffId = req.adminUser.id;
    }

    const contactName = cleanText(body.contact_name || related[meta.nameCol], 120);
    const mobile = normalizeMobile(body.mobile || related.mobile);
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Valid 10-digit mobile number is required." });
    }

    const now = nowIso();
    const code = generateRecordCode(db, "follow_ups", "follow_up_code", "VT-FUP");
    const todayIst = toIstDateString(new Date());
    const initialStatus =
      followUpDate < todayIst ? "Overdue" : followUpDate === todayIst ? "Due Today" : "Upcoming";

    const info = db
      .prepare(
        `INSERT INTO follow_ups (
          follow_up_code, category, related_id, related_code,
          contact_name, mobile, district, follow_up_date, follow_up_time,
          assigned_staff_id, priority, communication_method, remarks,
          next_follow_up_date, status, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        category,
        relatedId,
        related[meta.codeCol],
        contactName,
        mobile,
        related.district || null,
        followUpDate,
        followUpTime,
        assignedStaffId,
        priority,
        method,
        remarks,
        nextFollowUpDate,
        initialStatus,
        req.adminUser.id,
        now,
        now
      );

    const recordId = Number(info.lastInsertRowid);
    recordStatusChange(db, {
      module: "follow_up",
      recordId,
      previousStatus: null,
      newStatus: initialStatus,
      reason: `Scheduled via ${method}`,
      adminUser: req.adminUser,
    });

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Follow-up Scheduled",
      module: "follow_up",
      recordId,
      recordCode: code,
      newStatus: initialStatus,
      details: `${category} (${related[meta.codeCol]}) on ${followUpDate}`,
      ipAddress: getClientIp(req),
    });

    if (assignedStaffId && assignedStaffId !== req.adminUser.id) {
      createNotification(db, {
        recipientUserId: assignedStaffId,
        district: related.district || null,
        type: "follow_up_assigned",
        title: `Follow-up Assigned (${code})`,
        message: `${contactName} (${related[meta.codeCol]}) scheduled for ${followUpDate}`,
        module: "follow_up",
        recordId,
        recordCode: code,
      });
    }

    const created = db
      .prepare(
        `SELECT f.*, u.full_name AS assigned_staff_name
         FROM follow_ups f
         LEFT JOIN admin_users u ON u.id = f.assigned_staff_id
         WHERE f.id = ?`
      )
      .get(recordId);

    res.status(201).json({
      followUp: {
        ...created,
        computed_status: computeFollowUpStatus(created.follow_up_date, created.status),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM follow_ups WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Follow-up not found." });
    if (!canAccessRecord(req.adminUser, existing, { allowFollowUpCreator: true })) {
      return res.status(403).json({ error: "Access denied." });
    }

    const body = req.body || {};
    const status = body.status && FOLLOW_UP_STATUSES.includes(body.status) ? body.status : existing.status;
    const remarks = body.remarks !== undefined ? cleanOptionalText(body.remarks, 2000) : existing.remarks;
    const priority = body.priority && FOLLOW_UP_PRIORITIES.includes(body.priority) ? body.priority : existing.priority;
    const method =
      body.communication_method && COMMUNICATION_METHODS.includes(body.communication_method)
        ? body.communication_method
        : existing.communication_method;
    const nextFollowUpDate =
      body.next_follow_up_date !== undefined
        ? cleanOptionalText(body.next_follow_up_date, 20)
        : existing.next_follow_up_date;
    const nextFollowUpTime = cleanOptionalText(body.next_follow_up_time, 20);
    const nextRemarks = cleanOptionalText(body.next_remarks, 2000);

    let assignedStaffId = existing.assigned_staff_id;
    if (body.assigned_staff_id !== undefined && req.adminUser.role !== ADMIN_ROLES.STAFF) {
      assignedStaffId = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;
    }

    const now = nowIso();
    db.prepare(
      `UPDATE follow_ups SET
        status = ?, remarks = ?, priority = ?, communication_method = ?,
        next_follow_up_date = ?, assigned_staff_id = ?, updated_at = ?
       WHERE id = ?`
    ).run(status, remarks, priority, method, nextFollowUpDate, assignedStaffId, now, id);

    if (status !== existing.status) {
      recordStatusChange(db, {
        module: "follow_up",
        recordId: id,
        previousStatus: existing.status,
        newStatus: status,
        reason: remarks,
        adminUser: req.adminUser,
      });
    }

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Follow-up Updated",
      module: "follow_up",
      recordId: id,
      recordCode: existing.follow_up_code,
      previousStatus: existing.status !== status ? existing.status : null,
      newStatus: existing.status !== status ? status : null,
      ipAddress: getClientIp(req),
    });

    // If admin requested scheduling a subsequent follow-up, create a brand-new row (never overwrite history!)
    let nextCreated = null;
    if (body.create_next && nextFollowUpDate && /^\d{4}-\d{2}-\d{2}$/.test(nextFollowUpDate)) {
      const nextCode = generateRecordCode(db, "follow_ups", "follow_up_code", "VT-FUP");
      const todayIst = toIstDateString(new Date());
      const nextInitialStatus =
        nextFollowUpDate < todayIst
          ? "Overdue"
          : nextFollowUpDate === todayIst
          ? "Due Today"
          : "Upcoming";

      const info = db
        .prepare(
          `INSERT INTO follow_ups (
            follow_up_code, category, related_id, related_code,
            contact_name, mobile, district, follow_up_date, follow_up_time,
            assigned_staff_id, priority, communication_method, remarks,
            next_follow_up_date, status, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`
        )
        .run(
          nextCode,
          existing.category,
          existing.related_id,
          existing.related_code,
          existing.contact_name,
          existing.mobile,
          existing.district,
          nextFollowUpDate,
          nextFollowUpTime,
          assignedStaffId,
          priority,
          method,
          nextRemarks || `Follow-up after ${existing.follow_up_code}`,
          nextInitialStatus,
          req.adminUser.id,
          now,
          now
        );

      const nextId = Number(info.lastInsertRowid);
      logActivity(db, {
        adminUser: req.adminUser,
        action: "Follow-up Scheduled",
        module: "follow_up",
        recordId: nextId,
        recordCode: nextCode,
        newStatus: nextInitialStatus,
        details: `Scheduled next follow-up from ${existing.follow_up_code}`,
        ipAddress: getClientIp(req),
      });
      nextCreated = db.prepare("SELECT * FROM follow_ups WHERE id = ?").get(nextId);
    }

    const updated = db
      .prepare(
        `SELECT f.*, u.full_name AS assigned_staff_name
         FROM follow_ups f
         LEFT JOIN admin_users u ON u.id = f.assigned_staff_id
         WHERE f.id = ?`
      )
      .get(id);

    res.json({
      followUp: {
        ...updated,
        computed_status: computeFollowUpStatus(updated.follow_up_date, updated.status),
      },
      nextFollowUp: nextCreated,
    });
  } catch (err) {
    next(err);
  }
});

router.delete(
  "/:id",
  requireAuth,
  requireRole(ADMIN_ROLES.SUPER_ADMIN),
  (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existing = db.prepare("SELECT * FROM follow_ups WHERE id = ?").get(id);
      if (!existing) return res.status(404).json({ error: "Follow-up not found." });

      db.prepare("DELETE FROM follow_ups WHERE id = ?").run(id);
      logActivity(db, {
        adminUser: req.adminUser,
        action: "Record Deleted",
        module: "follow_up",
        recordId: id,
        recordCode: existing.follow_up_code,
        ipAddress: getClientIp(req),
      });

      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
