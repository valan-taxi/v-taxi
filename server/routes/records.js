import { Router } from "express";
import { getDb, generateRecordCode } from "../db/database.js";
import {
  ADMIN_ROLES,
  CONTACT_STATUSES,
  DRIVER_STATUSES,
  ENQUIRY_STATUSES,
  PARTNER_STATUSES,
  normalizeDistrict,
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
  isValidEmail,
  isValidIndianMobile,
  normalizeMobile,
} from "../utils/security.js";
import {
  computeFollowUpStatus,
  formatIstDateTime,
  istDayBoundsUtc,
  nowIso,
} from "../utils/time.js";

const router = Router();

const MODULE_META = {
  enquiries: {
    table: "customer_enquiries",
    codeCol: "enquiry_code",
    nameCol: "customer_name",
    moduleKey: "enquiry",
    followUpCategory: "Customer Enquiry",
    statuses: ENQUIRY_STATUSES,
    label: "Customer Enquiry",
    searchable: ["enquiry_code", "customer_name", "mobile", "email", "district", "pickup_location", "drop_location", "message"],
    sortable: ["created_at", "updated_at", "customer_name", "district", "status", "travel_date", "enquiry_code"],
  },
  partners: {
    table: "partner_applications",
    codeCol: "application_code",
    nameCol: "applicant_name",
    moduleKey: "partner",
    followUpCategory: "Fleet Partner",
    statuses: PARTNER_STATUSES,
    label: "Fleet Partner Application",
    searchable: ["application_code", "applicant_name", "mobile", "email", "district", "vehicle_category"],
    sortable: ["created_at", "updated_at", "applicant_name", "district", "status", "cabs_declared", "application_code"],
  },
  drivers: {
    table: "driver_applications",
    codeCol: "application_code",
    nameCol: "full_name",
    moduleKey: "driver",
    followUpCategory: "Driver Application",
    statuses: DRIVER_STATUSES,
    label: "Driver Application",
    searchable: ["application_code", "full_name", "mobile", "email", "district", "licence_number", "address"],
    sortable: ["created_at", "updated_at", "full_name", "district", "status", "application_code"],
  },
  contacts: {
    table: "contact_submissions",
    codeCol: "submission_code",
    nameCol: "name",
    moduleKey: "contact",
    followUpCategory: "General Contact",
    statuses: CONTACT_STATUSES,
    label: "Contact Submission",
    searchable: ["submission_code", "name", "mobile", "email", "district", "subject", "message"],
    sortable: ["created_at", "updated_at", "name", "district", "status", "submission_code"],
  },
};

function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(query.pageSize) || 20));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function buildSearchAndFilters(meta, query, user) {
  const scope = buildRecordScope(user, "t");
  const where = [scope.clause];
  const params = [...scope.params];

  const archived = query.archived === "true" || query.archived === "1" ? 1 : 0;
  where.push("t.is_archived = ?");
  params.push(archived);

  if (query.status && query.status !== "all") {
    where.push("t.status = ?");
    params.push(query.status);
  }
  if (query.district && query.district !== "all") {
    where.push("t.district = ?");
    params.push(normalizeDistrict(query.district));
  }
  if (query.assignedStaff && query.assignedStaff !== "all") {
    if (query.assignedStaff === "unassigned") {
      where.push("t.assigned_staff_id IS NULL");
    } else {
      where.push("t.assigned_staff_id = ?");
      params.push(Number(query.assignedStaff));
    }
  }
  if (query.vehicleCategory && query.vehicleCategory !== "all") {
    if (meta.moduleKey === "driver") {
      where.push("t.preferred_vehicle_category = ?");
    } else {
      where.push("t.vehicle_category = ?");
    }
    params.push(query.vehicleCategory);
  }
  if (query.serviceType && query.serviceType !== "all" && meta.moduleKey === "enquiry") {
    where.push("t.service_type = ?");
    params.push(query.serviceType);
  }
  if (query.fleetSize && query.fleetSize !== "all" && meta.moduleKey === "partners") {
    // not hit since moduleKey is 'partner'
  }
  if (query.fleetSize && query.fleetSize !== "all" && meta.moduleKey === "partner") {
    if (query.fleetSize === "1") where.push("t.cabs_declared = 1");
    else if (query.fleetSize === "2-5") where.push("t.cabs_declared BETWEEN 2 AND 5");
    else if (query.fleetSize === "6+") where.push("t.cabs_declared >= 6");
    else if (query.fleetSize === "0") where.push("t.cabs_declared = 0");
  }

  if (query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from)) {
    where.push("t.created_at >= ?");
    params.push(istDayBoundsUtc(query.from).startIso);
  }
  if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to)) {
    where.push("t.created_at <= ?");
    params.push(istDayBoundsUtc(query.to).endIso);
  }

  const search = cleanText(query.search || "", 120);
  if (search) {
    const like = `%${search}%`;
    const orCols = meta.searchable.map((col) => `t.${col} LIKE ?`).join(" OR ");
    where.push(`(${orCols})`);
    meta.searchable.forEach(() => params.push(like));
  }

  const sortBy = meta.sortable.includes(query.sortBy) ? query.sortBy : "created_at";
  const sortDir = query.sortDir === "asc" ? "ASC" : "DESC";

  return {
    whereSql: where.join(" AND "),
    params,
    orderSql: `t.${sortBy} ${sortDir}`,
  };
}

function getAssignableStaff(db, user, district = null) {
  const rows = db
    .prepare(
      `SELECT id, user_code, full_name, email, role, assigned_districts
       FROM admin_users
       WHERE status = 'active'
       ORDER BY full_name ASC`
    )
    .all();

  return rows
    .map((r) => {
      let districts = [];
      try {
        districts = JSON.parse(r.assigned_districts || "[]");
      } catch {
        districts = [];
      }
      return {
        id: r.id,
        user_code: r.user_code,
        full_name: r.full_name,
        email: r.email,
        role: r.role,
        assigned_districts: districts,
      };
    })
    .filter((r) => {
      if (user.role === ADMIN_ROLES.SUPER_ADMIN) return true;
      if (user.role === ADMIN_ROLES.BRANCH_ADMIN) {
        if (r.role === ADMIN_ROLES.SUPER_ADMIN) return false;
        if (!district) {
          return r.assigned_districts.some((d) => user.assigned_districts.includes(d));
        }
        return r.assigned_districts.includes(district);
      }
      return r.id === user.id;
    });
}

router.get("/staff-options", requireAuth, (req, res) => {
  const db = getDb();
  const district = req.query.district ? normalizeDistrict(req.query.district) : null;
  res.json({ staff: getAssignableStaff(db, req.adminUser, district) });
});

function registerModuleRoutes(routeSlug, meta) {
  // List with pagination, filtering, sorting
  router.get(`/${routeSlug}`, requireAuth, (req, res, next) => {
    try {
      const db = getDb();
      const { page, pageSize, offset } = parsePagination(req.query);
      const { whereSql, params, orderSql } = buildSearchAndFilters(meta, req.query, req.adminUser);

      const total = db
        .prepare(`SELECT COUNT(*) AS c FROM ${meta.table} t WHERE ${whereSql}`)
        .get(...params).c;

      const items = db
        .prepare(
          `SELECT t.*, u.full_name AS assigned_staff_name, u.user_code AS assigned_staff_code
           FROM ${meta.table} t
           LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
           WHERE ${whereSql}
           ORDER BY ${orderSql}
           LIMIT ? OFFSET ?`
        )
        .all(...params, pageSize, offset);

      let partnerTotals = null;
      if (meta.moduleKey === "partner") {
        partnerTotals = db
          .prepare(
            `SELECT
               COALESCE(SUM(t.cabs_declared), 0) AS totalDeclared,
               COALESCE(SUM(t.cabs_verified), 0) AS totalVerified,
               COALESCE(SUM(t.cabs_onboarded), 0) AS totalOnboarded
             FROM ${meta.table} t
             WHERE ${whereSql}`
          )
          .get(...params);
      }

      res.json({
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        partnerTotals,
      });
    } catch (err) {
      next(err);
    }
  });

  // Export CSV (selected ids OR filtered)
  router.get(`/${routeSlug}/export`, requireAuth, (req, res, next) => {
    try {
      const db = getDb();
      const idsParam = cleanText(req.query.ids || "", 2000);
      const { whereSql, params, orderSql } = buildSearchAndFilters(meta, req.query, req.adminUser);

      let finalWhere = whereSql;
      const finalParams = [...params];
      if (idsParam) {
        const ids = idsParam
          .split(",")
          .map((x) => Number(x.trim()))
          .filter((x) => Number.isInteger(x) && x > 0);
        if (ids.length) {
          finalWhere += ` AND t.id IN (${ids.map(() => "?").join(",")})`;
          finalParams.push(...ids);
        }
      }

      const rows = db
        .prepare(
          `SELECT t.*, u.full_name AS assigned_staff_name
           FROM ${meta.table} t
           LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
           WHERE ${finalWhere}
           ORDER BY ${orderSql}
           LIMIT 10000`
        )
        .all(...finalParams);

      let headers = [];
      let mapRow = () => [];
      if (meta.moduleKey === "enquiry") {
        headers = [
          "Enquiry ID", "Customer Name", "Mobile", "Email", "District",
          "Pickup Location", "Drop Location", "Travel Date", "Travel Time",
          "Service Type", "Vehicle Category", "Passengers", "Message",
          "Source", "Consent", "Assigned Staff", "Status", "Internal Remarks", "Submitted At (IST)"
        ];
        mapRow = (r) => [
          r.enquiry_code, r.customer_name, r.mobile, r.email || "", r.district,
          r.pickup_location, r.drop_location, r.travel_date || "", r.travel_time || "",
          r.service_type || "", r.vehicle_category || "", r.passengers || "", r.message || "",
          r.enquiry_source, r.consent ? "Yes" : "No", r.assigned_staff_name || "Unassigned",
          r.status, r.internal_remarks || "", formatIstDateTime(r.created_at),
        ];
      } else if (meta.moduleKey === "partner") {
        headers = [
          "Partner App ID", "Applicant Name", "Mobile", "Email", "District",
          "Cabs Declared", "Cabs Verified", "Cabs Onboarded", "Vehicle Category",
          "Consent", "Assigned Staff", "Status", "Verification Notes",
          "Rejection Reason", "Internal Remarks", "Applied At (IST)"
        ];
        mapRow = (r) => [
          r.application_code, r.applicant_name, r.mobile, r.email, r.district,
          r.cabs_declared, r.cabs_verified, r.cabs_onboarded, r.vehicle_category || "",
          r.consent ? "Yes" : "No", r.assigned_staff_name || "Unassigned", r.status,
          r.verification_notes || "", r.rejection_reason || "", r.internal_remarks || "",
          formatIstDateTime(r.created_at),
        ];
      } else if (meta.moduleKey === "driver") {
        headers = [
          "Driver App ID", "Full Name", "Mobile", "Email", "District", "Address",
          "Driving Experience", "Licence Number", "Preferred Vehicle", "Availability",
          "Consent", "Assigned Staff", "Status", "Interview Date",
          "Verification Remarks", "Approval/Rejection Reason", "Internal Remarks", "Applied At (IST)"
        ];
        mapRow = (r) => [
          r.application_code, r.full_name, r.mobile, r.email || "", r.district,
          r.address || "", r.driving_experience || "", r.licence_number || "",
          r.preferred_vehicle_category || "", r.availability || "", r.consent ? "Yes" : "No",
          r.assigned_staff_name || "Unassigned", r.status, r.interview_date || "",
          r.verification_remarks || "", r.approval_rejection_reason || "",
          r.internal_remarks || "", formatIstDateTime(r.created_at),
        ];
      } else {
        headers = [
          "Submission ID", "Name", "Mobile", "Email", "District",
          "Subject", "Message", "Consent", "Assigned Staff", "Status",
          "Internal Remarks", "Submitted At (IST)"
        ];
        mapRow = (r) => [
          r.submission_code, r.name, r.mobile, r.email || "", r.district || "",
          r.subject, r.message, r.consent ? "Yes" : "No",
          r.assigned_staff_name || "Unassigned", r.status,
          r.internal_remarks || "", formatIstDateTime(r.created_at),
        ];
      }

      const csvLines = [
        headers.map(csvEscape).join(","),
        ...rows.map((r) => mapRow(r).map(csvEscape).join(",")),
      ];

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Data Export",
        module: meta.moduleKey,
        details: `Exported ${rows.length} ${routeSlug} record(s) to CSV`,
        ipAddress: getClientIp(req),
      });

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="vtaxi-${routeSlug}-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      return res.send("\uFEFF" + csvLines.join("\r\n"));
    } catch (err) {
      next(err);
    }
  });

  // Get single record with notes, status history, follow-ups
  router.get(`/${routeSlug}/:id`, requireAuth, (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid record ID." });
      }

      const record = db
        .prepare(
          `SELECT t.*, u.full_name AS assigned_staff_name, u.user_code AS assigned_staff_code
           FROM ${meta.table} t
           LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
           WHERE t.id = ?`
        )
        .get(id);

      if (!record) {
        return res.status(404).json({ error: `${meta.label} not found.` });
      }
      if (!canAccessRecord(req.adminUser, record)) {
        return res.status(403).json({ error: "Access denied to this record." });
      }

      const notes = db
        .prepare(
          `SELECT * FROM internal_notes
           WHERE module = ? AND record_id = ?
           ORDER BY created_at DESC`
        )
        .all(meta.moduleKey, id);

      const history = db
        .prepare(
          `SELECT * FROM status_history
           WHERE module = ? AND record_id = ?
           ORDER BY created_at DESC`
        )
        .all(meta.moduleKey, id);

      const followUps = db
        .prepare(
          `SELECT f.*, u.full_name AS assigned_staff_name
           FROM follow_ups f
           LEFT JOIN admin_users u ON u.id = f.assigned_staff_id
           WHERE f.category = ? AND f.related_id = ?
           ORDER BY f.follow_up_date DESC, f.created_at DESC`
        )
        .all(meta.followUpCategory, id)
        .map((f) => ({
          ...f,
          computed_status: computeFollowUpStatus(f.follow_up_date, f.status),
        }));

      res.json({ record, notes, history, followUps });
    } catch (err) {
      next(err);
    }
  });

  // Bulk status update (Super Admin & Branch Admin)
  router.post(
    `/${routeSlug}/bulk-status`,
    requireAuth,
    requireRole(ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.BRANCH_ADMIN),
    (req, res, next) => {
      try {
        const ids = Array.isArray(req.body?.ids)
          ? req.body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [];
        const status = cleanText(req.body?.status, 60);
        const reason = cleanOptionalText(req.body?.reason, 300);

        if (!ids.length) {
          return res.status(400).json({ error: "Select at least one record." });
        }
        if (!meta.statuses.includes(status)) {
          return res.status(400).json({ error: "Invalid status value." });
        }

        const db = getDb();
        const now = nowIso();
        let updatedCount = 0;

        db.exec("BEGIN");
        try {
          for (const id of ids) {
            const existing = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(id);
            if (!existing || !canAccessRecord(req.adminUser, existing)) continue;
            if (existing.status === status) continue;

            db.prepare(`UPDATE ${meta.table} SET status = ?, updated_at = ? WHERE id = ?`).run(
              status,
              now,
              id
            );
            recordStatusChange(db, {
              module: meta.moduleKey,
              recordId: id,
              previousStatus: existing.status,
              newStatus: status,
              reason: reason || "Bulk status update",
              adminUser: req.adminUser,
            });
            logActivity(db, {
              adminUser: req.adminUser,
              action: "Bulk Status Update",
              module: meta.moduleKey,
              recordId: id,
              recordCode: existing[meta.codeCol],
              previousStatus: existing.status,
              newStatus: status,
              ipAddress: getClientIp(req),
            });
            updatedCount++;
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }

        res.json({ success: true, updatedCount });
      } catch (err) {
        next(err);
      }
    }
  );

  // Add internal note
  router.post(`/${routeSlug}/:id/notes`, requireAuth, (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const note = cleanText(req.body?.note, 2000);
      if (!note) {
        return res.status(400).json({ error: "Note text cannot be empty." });
      }

      const existing = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(id);
      if (!existing) return res.status(404).json({ error: `${meta.label} not found.` });
      if (!canAccessRecord(req.adminUser, existing)) {
        return res.status(403).json({ error: "Access denied." });
      }

      const now = nowIso();
      const info = db
        .prepare(
          `INSERT INTO internal_notes (module, record_id, admin_user_id, admin_name, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(meta.moduleKey, id, req.adminUser.id, req.adminUser.full_name, note, now);

      logActivity(db, {
        adminUser: req.adminUser,
        action: "Internal Note Added",
        module: meta.moduleKey,
        recordId: id,
        recordCode: existing[meta.codeCol],
        ipAddress: getClientIp(req),
      });

      const created = db
        .prepare("SELECT * FROM internal_notes WHERE id = ?")
        .get(Number(info.lastInsertRowid));
      res.status(201).json({ note: created });
    } catch (err) {
      next(err);
    }
  });

  // Archive / Restore (Super Admin & Branch Admin)
  router.post(
    `/${routeSlug}/:id/archive`,
    requireAuth,
    requireRole(ADMIN_ROLES.SUPER_ADMIN, ADMIN_ROLES.BRANCH_ADMIN),
    (req, res, next) => {
      try {
        const db = getDb();
        const id = Number(req.params.id);
        const archived = req.body?.archived === false ? 0 : 1;
        const existing = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(id);
        if (!existing) return res.status(404).json({ error: `${meta.label} not found.` });
        if (!canAccessRecord(req.adminUser, existing)) {
          return res.status(403).json({ error: "Access denied." });
        }

        const now = nowIso();
        db.prepare(
          `UPDATE ${meta.table} SET is_archived = ?, archived_at = ?, updated_at = ? WHERE id = ?`
        ).run(archived, archived ? now : null, now, id);

        logActivity(db, {
          adminUser: req.adminUser,
          action: archived ? "Record Archived" : "Record Restored",
          module: meta.moduleKey,
          recordId: id,
          recordCode: existing[meta.codeCol],
          ipAddress: getClientIp(req),
        });

        res.json({ success: true, is_archived: archived });
      } catch (err) {
        next(err);
      }
    }
  );

  // Permanent delete (Super Admin only)
  router.delete(
    `/${routeSlug}/:id`,
    requireAuth,
    requireRole(ADMIN_ROLES.SUPER_ADMIN),
    (req, res, next) => {
      try {
        const db = getDb();
        const id = Number(req.params.id);
        const existing = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(id);
        if (!existing) return res.status(404).json({ error: `${meta.label} not found.` });

        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM internal_notes WHERE module = ? AND record_id = ?").run(
            meta.moduleKey,
            id
          );
          db.prepare("DELETE FROM status_history WHERE module = ? AND record_id = ?").run(
            meta.moduleKey,
            id
          );
          db.prepare("DELETE FROM follow_ups WHERE category = ? AND related_id = ?").run(
            meta.followUpCategory,
            id
          );
          db.prepare(`DELETE FROM ${meta.table} WHERE id = ?`).run(id);
          logActivity(db, {
            adminUser: req.adminUser,
            action: "Record Deleted",
            module: meta.moduleKey,
            recordId: id,
            recordCode: existing[meta.codeCol],
            details: `Permanently deleted ${existing[meta.nameCol]}`,
            ipAddress: getClientIp(req),
          });
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }

        res.json({ success: true });
      } catch (err) {
        next(err);
      }
    }
  );
}

registerModuleRoutes("enquiries", MODULE_META.enquiries);
registerModuleRoutes("partners", MODULE_META.partners);
registerModuleRoutes("drivers", MODULE_META.drivers);
registerModuleRoutes("contacts", MODULE_META.contacts);

// Create Customer Enquiry manually from Admin
router.post("/enquiries", requireAuth, (req, res, next) => {
  try {
    const body = req.body || {};
    const customerName = cleanText(body.customer_name, 120);
    const mobile = normalizeMobile(body.mobile || "");
    const email = cleanOptionalText(body.email, 160);
    const district = normalizeDistrict(body.district || body.pickup_location || "");
    const pickupLocation = cleanText(body.pickup_location, 150);
    const dropLocation = cleanText(body.drop_location, 150);
    const travelDate = cleanOptionalText(body.travel_date, 30);
    const travelTime = cleanOptionalText(body.travel_time, 30);
    const serviceType = cleanOptionalText(body.service_type, 100);
    const vehicleCategory = cleanOptionalText(body.vehicle_category, 100);
    const passengers = cleanOptionalText(body.passengers, 60);
    const message = cleanOptionalText(body.message, 2000);
    const enquirySource = cleanText(body.enquiry_source || "Manual Admin Entry", 80);
    const internalRemarks = cleanOptionalText(body.internal_remarks, 2000);
    const status = ENQUIRY_STATUSES.includes(body.status) ? body.status : "New";
    let assignedStaffId = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;

    if (req.adminUser.role === ADMIN_ROLES.BRANCH_ADMIN) {
      if (!req.adminUser.assigned_districts.includes(district)) {
        return res.status(403).json({
          error: "You can only create enquiries in your assigned districts.",
        });
      }
    } else if (req.adminUser.role === ADMIN_ROLES.STAFF) {
      assignedStaffId = req.adminUser.id;
    }

    if (!customerName || customerName.length < 2) {
      return res.status(400).json({ error: "Customer name is required." });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Valid 10-digit Indian mobile number is required." });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ error: "Valid email address is required." });
    }
    if (!district || !pickupLocation || !dropLocation) {
      return res.status(400).json({ error: "District, pickup location, and drop location are required." });
    }

    const db = getDb();
    const now = nowIso();
    const code = generateRecordCode(db, "customer_enquiries", "enquiry_code", "VT-ENQ");

    const info = db
      .prepare(
        `INSERT INTO customer_enquiries (
          enquiry_code, customer_name, mobile, email, district,
          pickup_location, drop_location, travel_date, travel_time,
          service_type, vehicle_category, passengers, message,
          enquiry_source, consent, assigned_staff_id, status, internal_remarks,
          is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        code,
        customerName,
        mobile,
        email,
        district,
        pickupLocation,
        dropLocation,
        travelDate,
        travelTime,
        serviceType,
        vehicleCategory,
        passengers,
        message,
        enquirySource,
        assignedStaffId,
        status,
        internalRemarks,
        now,
        now
      );

    const recordId = Number(info.lastInsertRowid);
    recordStatusChange(db, {
      module: "enquiry",
      recordId,
      previousStatus: null,
      newStatus: status,
      reason: "Created manually in admin panel",
      adminUser: req.adminUser,
    });
    logActivity(db, {
      adminUser: req.adminUser,
      action: "Record Created",
      module: "enquiry",
      recordId,
      recordCode: code,
      newStatus: status,
      ipAddress: getClientIp(req),
    });

    if (assignedStaffId && assignedStaffId !== req.adminUser.id) {
      createNotification(db, {
        recipientUserId: assignedStaffId,
        district,
        type: "assigned_record",
        title: `Enquiry Assigned (${code})`,
        message: `${customerName} (${pickupLocation} → ${dropLocation}) was assigned to you.`,
        module: "enquiry",
        recordId,
        recordCode: code,
      });
    }

    const created = db.prepare("SELECT * FROM customer_enquiries WHERE id = ?").get(recordId);
    res.status(201).json({ record: created });
  } catch (err) {
    next(err);
  }
});

// Update Customer Enquiry
router.patch("/enquiries/:id", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM customer_enquiries WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Customer enquiry not found." });
    if (!canAccessRecord(req.adminUser, existing)) {
      return res.status(403).json({ error: "Access denied." });
    }

    const body = req.body || {};
    const customerName = body.customer_name !== undefined ? cleanText(body.customer_name, 120) : existing.customer_name;
    const mobile = body.mobile !== undefined ? normalizeMobile(body.mobile) : existing.mobile;
    const email = body.email !== undefined ? cleanOptionalText(body.email, 160) : existing.email;
    const district = body.district !== undefined ? normalizeDistrict(body.district) : existing.district;
    const pickupLocation = body.pickup_location !== undefined ? cleanText(body.pickup_location, 150) : existing.pickup_location;
    const dropLocation = body.drop_location !== undefined ? cleanText(body.drop_location, 150) : existing.drop_location;
    const travelDate = body.travel_date !== undefined ? cleanOptionalText(body.travel_date, 30) : existing.travel_date;
    const travelTime = body.travel_time !== undefined ? cleanOptionalText(body.travel_time, 30) : existing.travel_time;
    const serviceType = body.service_type !== undefined ? cleanOptionalText(body.service_type, 100) : existing.service_type;
    const vehicleCategory = body.vehicle_category !== undefined ? cleanOptionalText(body.vehicle_category, 100) : existing.vehicle_category;
    const passengers = body.passengers !== undefined ? cleanOptionalText(body.passengers, 60) : existing.passengers;
    const message = body.message !== undefined ? cleanOptionalText(body.message, 2000) : existing.message;
    const internalRemarks = body.internal_remarks !== undefined ? cleanOptionalText(body.internal_remarks, 2000) : existing.internal_remarks;
    const status = body.status !== undefined ? cleanText(body.status, 60) : existing.status;
    let assignedStaffId = existing.assigned_staff_id;
    if (body.assigned_staff_id !== undefined && req.adminUser.role !== ADMIN_ROLES.STAFF) {
      assignedStaffId = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;
    }

    if (!customerName) return res.status(400).json({ error: "Customer name is required." });
    if (!isValidIndianMobile(mobile)) return res.status(400).json({ error: "Valid 10-digit mobile number required." });
    if (email && !isValidEmail(email)) return res.status(400).json({ error: "Valid email required." });
    if (!ENQUIRY_STATUSES.includes(status)) return res.status(400).json({ error: "Invalid enquiry status." });

    const now = nowIso();
    db.prepare(
      `UPDATE customer_enquiries SET
        customer_name = ?, mobile = ?, email = ?, district = ?,
        pickup_location = ?, drop_location = ?, travel_date = ?, travel_time = ?,
        service_type = ?, vehicle_category = ?, passengers = ?, message = ?,
        assigned_staff_id = ?, status = ?, internal_remarks = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      customerName, mobile, email, district,
      pickupLocation, dropLocation, travelDate, travelTime,
      serviceType, vehicleCategory, passengers, message,
      assignedStaffId, status, internalRemarks, now, id
    );

    if (status !== existing.status) {
      recordStatusChange(db, {
        module: "enquiry",
        recordId: id,
        previousStatus: existing.status,
        newStatus: status,
        reason: cleanOptionalText(body.status_reason, 300),
        adminUser: req.adminUser,
      });
    }
    if (assignedStaffId !== existing.assigned_staff_id) {
      logActivity(db, {
        adminUser: req.adminUser,
        action: "Staff Assignment",
        module: "enquiry",
        recordId: id,
        recordCode: existing.enquiry_code,
        details: `Assigned staff ID: ${assignedStaffId || "Unassigned"}`,
        ipAddress: getClientIp(req),
      });
      if (assignedStaffId && assignedStaffId !== req.adminUser.id) {
        createNotification(db, {
          recipientUserId: assignedStaffId,
          district,
          type: "assigned_record",
          title: `Enquiry Assigned (${existing.enquiry_code})`,
          message: `${customerName} (${pickupLocation} → ${dropLocation}) was assigned to you.`,
          module: "enquiry",
          recordId: id,
          recordCode: existing.enquiry_code,
        });
      }
    }

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Record Updated",
      module: "enquiry",
      recordId: id,
      recordCode: existing.enquiry_code,
      previousStatus: existing.status !== status ? existing.status : null,
      newStatus: existing.status !== status ? status : null,
      ipAddress: getClientIp(req),
    });

    const updated = db
      .prepare(
        `SELECT t.*, u.full_name AS assigned_staff_name
         FROM customer_enquiries t
         LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
         WHERE t.id = ?`
      )
      .get(id);
    res.json({ record: updated });
  } catch (err) {
    next(err);
  }
});

// Update Fleet Partner Application
router.patch("/partners/:id", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM partner_applications WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Partner application not found." });
    if (!canAccessRecord(req.adminUser, existing)) {
      return res.status(403).json({ error: "Access denied." });
    }

    const body = req.body || {};
    const applicantName = body.applicant_name !== undefined ? cleanText(body.applicant_name, 120) : existing.applicant_name;
    const mobile = body.mobile !== undefined ? normalizeMobile(body.mobile) : existing.mobile;
    const email = body.email !== undefined ? cleanText(body.email, 160) : existing.email;
    const district = body.district !== undefined ? normalizeDistrict(body.district) : existing.district;
    const cabsDeclared = body.cabs_declared !== undefined ? Number(body.cabs_declared) : existing.cabs_declared;
    const cabsVerified = body.cabs_verified !== undefined ? Number(body.cabs_verified) : existing.cabs_verified;
    const cabsOnboarded = body.cabs_onboarded !== undefined ? Number(body.cabs_onboarded) : existing.cabs_onboarded;
    const vehicleCategory = body.vehicle_category !== undefined ? cleanOptionalText(body.vehicle_category, 100) : existing.vehicle_category;
    const verificationNotes = body.verification_notes !== undefined ? cleanOptionalText(body.verification_notes, 2000) : existing.verification_notes;
    const rejectionReason = body.rejection_reason !== undefined ? cleanOptionalText(body.rejection_reason, 1000) : existing.rejection_reason;
    const internalRemarks = body.internal_remarks !== undefined ? cleanOptionalText(body.internal_remarks, 2000) : existing.internal_remarks;
    const status = body.status !== undefined ? cleanText(body.status, 60) : existing.status;

    if ((status === "Approved" || status === "Onboarded" || status === "Rejected") && req.adminUser.role === ADMIN_ROLES.STAFF) {
      return res.status(403).json({ error: "Only Branch Admin or Super Admin can approve, onboard, or reject partner applications." });
    }
    if (status === "Rejected" && !rejectionReason) {
      return res.status(400).json({ error: "Please provide a rejection reason." });
    }
    if (!PARTNER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid partner application status." });
    }
    if (!applicantName || !isValidIndianMobile(mobile) || !isValidEmail(email)) {
      return res.status(400).json({ error: "Valid applicant name, mobile, and email are required." });
    }
    if ([cabsDeclared, cabsVerified, cabsOnboarded].some((n) => !Number.isInteger(n) || n < 0 || n > 1000)) {
      return res.status(400).json({ error: "Cab counts must be valid non-negative integers." });
    }

    let assignedStaffId = existing.assigned_staff_id;
    if (body.assigned_staff_id !== undefined && req.adminUser.role !== ADMIN_ROLES.STAFF) {
      assignedStaffId = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;
    }

    const now = nowIso();
    db.prepare(
      `UPDATE partner_applications SET
        applicant_name = ?, mobile = ?, email = ?, district = ?,
        cabs_declared = ?, cabs_verified = ?, cabs_onboarded = ?,
        vehicle_category = ?, assigned_staff_id = ?, status = ?,
        verification_notes = ?, rejection_reason = ?, internal_remarks = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      applicantName, mobile, email, district,
      cabsDeclared, cabsVerified, cabsOnboarded,
      vehicleCategory, assignedStaffId, status,
      verificationNotes, rejectionReason, internalRemarks, now, id
    );

    if (status !== existing.status) {
      recordStatusChange(db, {
        module: "partner",
        recordId: id,
        previousStatus: existing.status,
        newStatus: status,
        reason: status === "Rejected" ? rejectionReason : cleanOptionalText(body.status_reason, 300),
        adminUser: req.adminUser,
      });
    }

    const actionName =
      status !== existing.status && (status === "Approved" || status === "Onboarded")
        ? "Application Approval"
        : status !== existing.status && status === "Rejected"
        ? "Application Rejection"
        : "Record Updated";

    logActivity(db, {
      adminUser: req.adminUser,
      action: actionName,
      module: "partner",
      recordId: id,
      recordCode: existing.application_code,
      previousStatus: existing.status !== status ? existing.status : null,
      newStatus: existing.status !== status ? status : null,
      ipAddress: getClientIp(req),
    });

    if (assignedStaffId !== existing.assigned_staff_id && assignedStaffId && assignedStaffId !== req.adminUser.id) {
      createNotification(db, {
        recipientUserId: assignedStaffId,
        district,
        type: "assigned_record",
        title: `Partner Application Assigned (${existing.application_code})`,
        message: `${applicantName} (${district}) was assigned to you.`,
        module: "partner",
        recordId: id,
        recordCode: existing.application_code,
      });
    }

    const updated = db
      .prepare(
        `SELECT t.*, u.full_name AS assigned_staff_name
         FROM partner_applications t
         LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
         WHERE t.id = ?`
      )
      .get(id);
    res.json({ record: updated });
  } catch (err) {
    next(err);
  }
});

// Update Driver Application
router.patch("/drivers/:id", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM driver_applications WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Driver application not found." });
    if (!canAccessRecord(req.adminUser, existing)) {
      return res.status(403).json({ error: "Access denied." });
    }

    const body = req.body || {};
    const fullName = body.full_name !== undefined ? cleanText(body.full_name, 120) : existing.full_name;
    const mobile = body.mobile !== undefined ? normalizeMobile(body.mobile) : existing.mobile;
    const email = body.email !== undefined ? cleanOptionalText(body.email, 160) : existing.email;
    const district = body.district !== undefined ? normalizeDistrict(body.district) : existing.district;
    const address = body.address !== undefined ? cleanOptionalText(body.address, 400) : existing.address;
    const drivingExperience = body.driving_experience !== undefined ? cleanOptionalText(body.driving_experience, 60) : existing.driving_experience;
    const licenceNumber = body.licence_number !== undefined ? cleanOptionalText(String(body.licence_number || "").toUpperCase(), 40) : existing.licence_number;
    const preferredVehicleCategory = body.preferred_vehicle_category !== undefined ? cleanOptionalText(body.preferred_vehicle_category, 100) : existing.preferred_vehicle_category;
    const availability = body.availability !== undefined ? cleanOptionalText(body.availability, 80) : existing.availability;
    const verificationRemarks = body.verification_remarks !== undefined ? cleanOptionalText(body.verification_remarks, 2000) : existing.verification_remarks;
    const approvalRejectionReason = body.approval_rejection_reason !== undefined ? cleanOptionalText(body.approval_rejection_reason, 1000) : existing.approval_rejection_reason;
    const interviewDate = body.interview_date !== undefined ? cleanOptionalText(body.interview_date, 40) : existing.interview_date;
    const internalRemarks = body.internal_remarks !== undefined ? cleanOptionalText(body.internal_remarks, 2000) : existing.internal_remarks;
    const status = body.status !== undefined ? cleanText(body.status, 60) : existing.status;

    if ((status === "Approved" || status === "Onboarded" || status === "Rejected") && req.adminUser.role === ADMIN_ROLES.STAFF) {
      return res.status(403).json({ error: "Only Branch Admin or Super Admin can approve, onboard, or reject driver applications." });
    }
    if (status === "Rejected" && !approvalRejectionReason) {
      return res.status(400).json({ error: "Please provide a rejection reason." });
    }
    if (!DRIVER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid driver application status." });
    }
    if (!fullName || !isValidIndianMobile(mobile) || (email && !isValidEmail(email))) {
      return res.status(400).json({ error: "Valid driver name, mobile, and optional email are required." });
    }

    let assignedStaffId = existing.assigned_staff_id;
    if (body.assigned_staff_id !== undefined && req.adminUser.role !== ADMIN_ROLES.STAFF) {
      assignedStaffId = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;
    }

    const now = nowIso();
    db.prepare(
      `UPDATE driver_applications SET
        full_name = ?, mobile = ?, email = ?, district = ?, address = ?,
        driving_experience = ?, licence_number = ?, preferred_vehicle_category = ?,
        availability = ?, assigned_staff_id = ?, status = ?,
        verification_remarks = ?, approval_rejection_reason = ?, interview_date = ?,
        internal_remarks = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      fullName, mobile, email, district, address,
      drivingExperience, licenceNumber, preferredVehicleCategory,
      availability, assignedStaffId, status,
      verificationRemarks, approvalRejectionReason, interviewDate,
      internalRemarks, now, id
    );

    if (status !== existing.status) {
      recordStatusChange(db, {
        module: "driver",
        recordId: id,
        previousStatus: existing.status,
        newStatus: status,
        reason: approvalRejectionReason || cleanOptionalText(body.status_reason, 300),
        adminUser: req.adminUser,
      });
    }

    const actionName =
      status !== existing.status && (status === "Approved" || status === "Onboarded")
        ? "Application Approval"
        : status !== existing.status && status === "Rejected"
        ? "Application Rejection"
        : "Record Updated";

    logActivity(db, {
      adminUser: req.adminUser,
      action: actionName,
      module: "driver",
      recordId: id,
      recordCode: existing.application_code,
      previousStatus: existing.status !== status ? existing.status : null,
      newStatus: existing.status !== status ? status : null,
      ipAddress: getClientIp(req),
    });

    if (assignedStaffId !== existing.assigned_staff_id && assignedStaffId && assignedStaffId !== req.adminUser.id) {
      createNotification(db, {
        recipientUserId: assignedStaffId,
        district,
        type: "assigned_record",
        title: `Driver Application Assigned (${existing.application_code})`,
        message: `${fullName} (${district}) was assigned to you.`,
        module: "driver",
        recordId: id,
        recordCode: existing.application_code,
      });
    }

    const updated = db
      .prepare(
        `SELECT t.*, u.full_name AS assigned_staff_name
         FROM driver_applications t
         LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
         WHERE t.id = ?`
      )
      .get(id);
    res.json({ record: updated });
  } catch (err) {
    next(err);
  }
});

// Update Contact Submission
router.patch("/contacts/:id", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM contact_submissions WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Contact submission not found." });
    if (!canAccessRecord(req.adminUser, existing)) {
      return res.status(403).json({ error: "Access denied." });
    }

    const body = req.body || {};
    const status = body.status !== undefined ? cleanText(body.status, 60) : existing.status;
    const internalRemarks = body.internal_remarks !== undefined ? cleanOptionalText(body.internal_remarks, 2000) : existing.internal_remarks;
    let assignedStaffId = existing.assigned_staff_id;
    if (body.assigned_staff_id !== undefined && req.adminUser.role !== ADMIN_ROLES.STAFF) {
      assignedStaffId = body.assigned_staff_id ? Number(body.assigned_staff_id) : null;
    }

    if (!CONTACT_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid contact status." });
    }

    const now = nowIso();
    db.prepare(
      `UPDATE contact_submissions SET assigned_staff_id = ?, status = ?, internal_remarks = ?, updated_at = ? WHERE id = ?`
    ).run(assignedStaffId, status, internalRemarks, now, id);

    if (status !== existing.status) {
      recordStatusChange(db, {
        module: "contact",
        recordId: id,
        previousStatus: existing.status,
        newStatus: status,
        reason: cleanOptionalText(body.status_reason, 300),
        adminUser: req.adminUser,
      });
    }

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Record Updated",
      module: "contact",
      recordId: id,
      recordCode: existing.submission_code,
      previousStatus: existing.status !== status ? existing.status : null,
      newStatus: existing.status !== status ? status : null,
      ipAddress: getClientIp(req),
    });

    if (assignedStaffId !== existing.assigned_staff_id && assignedStaffId && assignedStaffId !== req.adminUser.id) {
      createNotification(db, {
        recipientUserId: assignedStaffId,
        district: existing.district,
        type: "assigned_record",
        title: `Contact Submission Assigned (${existing.submission_code})`,
        message: `${existing.name} — ${existing.subject}`,
        module: "contact",
        recordId: id,
        recordCode: existing.submission_code,
      });
    }

    const updated = db
      .prepare(
        `SELECT t.*, u.full_name AS assigned_staff_name
         FROM contact_submissions t
         LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
         WHERE t.id = ?`
      )
      .get(id);
    res.json({ record: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
