import { Router } from "express";
import { getDb } from "../db/database.js";
import { ADMIN_ROLES, normalizeDistrict } from "../config/constants.js";
import { buildRecordScope, getClientIp, requireAuth } from "../middleware/auth.js";
import { logActivity } from "../services/audit.js";
import { cleanText, csvEscape } from "../utils/security.js";
import { formatIstDateTime, istDayBoundsUtc } from "../utils/time.js";

const router = Router();

// District-wise statistics across all 38 Tamil Nadu districts
router.get("/districts", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const user = req.adminUser;
    const scope = buildRecordScope(user);
    const fuScope = buildRecordScope(user);

    let districts = db
      .prepare("SELECT * FROM districts ORDER BY sort_order ASC, name ASC")
      .all();

    if (user.role === ADMIN_ROLES.BRANCH_ADMIN) {
      districts = districts.filter((d) => user.assigned_districts.includes(d.name));
    }

    const from = typeof req.query.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from) ? req.query.from : "";
    const to = typeof req.query.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to) ? req.query.to : "";
    const dateClauses = [];
    const dateParams = [];
    if (from) {
      dateClauses.push("created_at >= ?");
      dateParams.push(istDayBoundsUtc(from).startIso);
    }
    if (to) {
      dateClauses.push("created_at <= ?");
      dateParams.push(istDayBoundsUtc(to).endIso);
    }
    const dateSql = dateClauses.length ? `AND ${dateClauses.join(" AND ")}` : "";

    const enqRows = db
      .prepare(
        `SELECT district, COUNT(*) AS count FROM customer_enquiries
         WHERE is_archived = 0 AND ${scope.clause} ${dateSql}
         GROUP BY district`
      )
      .all(...scope.params, ...dateParams);

    const prtRows = db
      .prepare(
        `SELECT district,
                COUNT(*) AS total_apps,
                SUM(CASE WHEN status IN ('Approved', 'Onboarded') THEN 1 ELSE 0 END) AS approved_apps,
                COALESCE(SUM(cabs_declared), 0) AS declared_vehicles,
                COALESCE(SUM(cabs_onboarded), 0) AS onboarded_vehicles
         FROM partner_applications
         WHERE is_archived = 0 AND ${scope.clause} ${dateSql}
         GROUP BY district`
      )
      .all(...scope.params, ...dateParams);

    const drvRows = db
      .prepare(
        `SELECT district,
                COUNT(*) AS total_apps,
                SUM(CASE WHEN status IN ('Approved', 'Onboarded') THEN 1 ELSE 0 END) AS approved_apps
         FROM driver_applications
         WHERE is_archived = 0 AND ${scope.clause} ${dateSql}
         GROUP BY district`
      )
      .all(...scope.params, ...dateParams);

    const fuRows = db
      .prepare(
        `SELECT district, COUNT(*) AS count FROM follow_ups
         WHERE status NOT IN ('Completed', 'Cancelled', 'Rescheduled') AND ${fuScope.clause}
         GROUP BY district`
      )
      .all(...fuScope.params);

    const enqMap = new Map(enqRows.map((r) => [r.district, r.count]));
    const prtMap = new Map(prtRows.map((r) => [r.district, r]));
    const drvMap = new Map(drvRows.map((r) => [r.district, r]));
    const fuMap = new Map(fuRows.map((r) => [r.district, r.count]));

    const result = districts.map((d) => {
      const p = prtMap.get(d.name);
      const dr = drvMap.get(d.name);
      return {
        id: d.id,
        name: d.name,
        tamil_name: d.tamil_name,
        code: d.code,
        office_type: d.office_type,
        is_active: Boolean(d.is_active),
        customer_enquiries: enqMap.get(d.name) || 0,
        partner_applications: p?.total_apps || 0,
        approved_partners: p?.approved_apps || 0,
        declared_vehicles: p?.declared_vehicles || 0,
        onboarded_vehicles: p?.onboarded_vehicles || 0,
        driver_applications: dr?.total_apps || 0,
        approved_drivers: dr?.approved_apps || 0,
        pending_follow_ups: fuMap.get(d.name) || 0,
      };
    });

    res.json({ districts: result });
  } catch (err) {
    next(err);
  }
});

// Unified filtered reports & export
function queryUnifiedReport(db, user, query) {
  const category = query.category || "all"; // all | enquiries | partners | drivers | contacts
  const district = query.district && query.district !== "all" ? normalizeDistrict(query.district) : "";
  const status = query.status && query.status !== "all" ? query.status : "";
  const vehicleCategory = query.vehicleCategory && query.vehicleCategory !== "all" ? query.vehicleCategory : "";
  const assignedStaff = query.assignedStaff && query.assignedStaff !== "all" ? query.assignedStaff : "";
  const from = typeof query.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? query.from : "";
  const to = typeof query.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? query.to : "";
  const search = cleanText(query.search || "", 120).toLowerCase();

  const scope = buildRecordScope(user, "t");
  const sources = [
    {
      key: "enquiries",
      label: "Customer Enquiry",
      table: "customer_enquiries",
      codeCol: "enquiry_code",
      nameCol: "customer_name",
      vehicleCol: "vehicle_category",
      summarySql: "t.pickup_location || ' → ' || t.drop_location",
    },
    {
      key: "partners",
      label: "Fleet Partner",
      table: "partner_applications",
      codeCol: "application_code",
      nameCol: "applicant_name",
      vehicleCol: "vehicle_category",
      summarySql: "CAST(t.cabs_declared AS TEXT) || ' cabs declared (' || CAST(t.cabs_onboarded AS TEXT) || ' onboarded)'",
    },
    {
      key: "drivers",
      label: "Driver Application",
      table: "driver_applications",
      codeCol: "application_code",
      nameCol: "full_name",
      vehicleCol: "preferred_vehicle_category",
      summarySql: "COALESCE(t.licence_number, 'No licence') || ' • ' || COALESCE(t.driving_experience, 'Exp N/A')",
    },
    {
      key: "contacts",
      label: "General Contact",
      table: "contact_submissions",
      codeCol: "submission_code",
      nameCol: "name",
      vehicleCol: null,
      summarySql: "t.subject",
    },
  ];

  const selectedSources =
    category === "all" ? sources : sources.filter((s) => s.key === category);

  let combined = [];

  for (const src of selectedSources) {
    if (vehicleCategory && !src.vehicleCol) continue;

    const where = ["t.is_archived = 0", scope.clause];
    const params = [...scope.params];

    if (district) {
      where.push("t.district = ?");
      params.push(district);
    }
    if (status) {
      where.push("t.status = ?");
      params.push(status);
    }
    if (vehicleCategory && src.vehicleCol) {
      where.push(`t.${src.vehicleCol} = ?`);
      params.push(vehicleCategory);
    }
    if (assignedStaff) {
      if (assignedStaff === "unassigned") {
        where.push("t.assigned_staff_id IS NULL");
      } else {
        where.push("t.assigned_staff_id = ?");
        params.push(Number(assignedStaff));
      }
    }
    if (from) {
      where.push("t.created_at >= ?");
      params.push(istDayBoundsUtc(from).startIso);
    }
    if (to) {
      where.push("t.created_at <= ?");
      params.push(istDayBoundsUtc(to).endIso);
    }

    const rows = db
      .prepare(
        `SELECT t.id,
                t.${src.codeCol} AS reference_code,
                '${src.key}' AS category_key,
                '${src.label}' AS category_label,
                t.${src.nameCol} AS name,
                t.mobile,
                t.email,
                t.district,
                ${src.vehicleCol ? `t.${src.vehicleCol}` : "NULL"} AS vehicle_category,
                ${src.summarySql} AS details,
                t.status,
                u.full_name AS assigned_staff_name,
                t.created_at
         FROM ${src.table} t
         LEFT JOIN admin_users u ON u.id = t.assigned_staff_id
         WHERE ${where.join(" AND ")}`
      )
      .all(...params);

    combined = combined.concat(rows);
  }

  if (search) {
    combined = combined.filter((r) =>
      [r.reference_code, r.name, r.mobile, r.email, r.district, r.details, r.status]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(search))
    );
  }

  combined.sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
  return combined;
}

router.get("/", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const rows = queryUnifiedReport(db, req.adminUser, req.query);
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 25));
    const total = rows.length;
    const items = rows.slice((page - 1) * pageSize, page * pageSize);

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
});

router.get("/export", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    let rows = queryUnifiedReport(db, req.adminUser, req.query);

    const selectedKeys = cleanText(req.query.selected || "", 5000);
    if (selectedKeys) {
      const allowed = new Set(selectedKeys.split(",").map((s) => s.trim()).filter(Boolean));
      rows = rows.filter((r) => allowed.has(`${r.category_key}:${r.id}`));
    }

    const headers = [
      "Reference ID", "Category", "Name", "Mobile", "Email", "District",
      "Vehicle Category", "Details", "Assigned Staff", "Status", "Submitted At (IST)"
    ];

    const lines = [
      headers.map(csvEscape).join(","),
      ...rows.map((r) =>
        [
          r.reference_code,
          r.category_label,
          r.name,
          r.mobile,
          r.email || "",
          r.district || "",
          r.vehicle_category || "",
          r.details || "",
          r.assigned_staff_name || "Unassigned",
          r.status,
          formatIstDateTime(r.created_at),
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];

    logActivity(db, {
      adminUser: req.adminUser,
      action: "Data Export",
      module: "reports",
      details: `Exported ${rows.length} unified report record(s) to CSV`,
      ipAddress: getClientIp(req),
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="vtaxi-report-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send("\uFEFF" + lines.join("\r\n"));
  } catch (err) {
    next(err);
  }
});

export default router;
