import { Router } from "express";
import { getDb } from "../db/database.js";
import { ADMIN_ROLES } from "../config/constants.js";
import { buildRecordScope, requireAuth } from "../middleware/auth.js";
import {
  computeFollowUpStatus,
  istDayBoundsUtc,
  toIstDateString,
} from "../utils/time.js";

const router = Router();

function buildDateFilter(fromDate, toDate, column = "created_at") {
  const clauses = [];
  const params = [];
  if (fromDate) {
    clauses.push(`${column} >= ?`);
    params.push(istDayBoundsUtc(fromDate).startIso);
  }
  if (toDate) {
    clauses.push(`${column} <= ?`);
    params.push(istDayBoundsUtc(toDate).endIso);
  }
  if (!clauses.length) return { clause: "1=1", params: [] };
  return { clause: clauses.join(" AND "), params };
}

router.get("/", requireAuth, (req, res, next) => {
  try {
    const db = getDb();
    const user = req.adminUser;
    const todayIst = toIstDateString(new Date());
    const { startIso: todayStart, endIso: todayEnd } = istDayBoundsUtc(todayIst);

    // Optional date range filter for analytics
    const fromDate = typeof req.query.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
      ? req.query.from
      : "";
    const toDate = typeof req.query.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)
      ? req.query.to
      : "";

    const scope = buildRecordScope(user);
    const fuScope = buildRecordScope(user, "", { includeDistrictForStaff: false });
    const dateFilter = buildDateFilter(fromDate, toDate);

    // Core KPI cards (all real DB counts)
    const totalEnquiries = db
      .prepare(
        `SELECT COUNT(*) AS c FROM customer_enquiries WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const newEnquiries = db
      .prepare(
        `SELECT COUNT(*) AS c FROM customer_enquiries WHERE is_archived = 0 AND status = 'New' AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const pendingEnquiries = db
      .prepare(
        `SELECT COUNT(*) AS c FROM customer_enquiries WHERE is_archived = 0 AND status IN ('New', 'Contacted', 'Follow-up Required', 'Quotation Shared') AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const totalPartners = db
      .prepare(
        `SELECT COUNT(*) AS c FROM partner_applications WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const approvedPartners = db
      .prepare(
        `SELECT COUNT(*) AS c FROM partner_applications WHERE is_archived = 0 AND status IN ('Approved', 'Onboarded') AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const totalDrivers = db
      .prepare(
        `SELECT COUNT(*) AS c FROM driver_applications WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const approvedDrivers = db
      .prepare(
        `SELECT COUNT(*) AS c FROM driver_applications WHERE is_archived = 0 AND status IN ('Approved', 'Onboarded') AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const totalContacts = db
      .prepare(
        `SELECT COUNT(*) AS c FROM contact_submissions WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause}`
      )
      .get(...scope.params, ...dateFilter.params).c;

    const pendingFollowUps = db
      .prepare(
        `SELECT COUNT(*) AS c FROM follow_ups WHERE status NOT IN ('Completed', 'Cancelled', 'Rescheduled') AND ${fuScope.clause}`
      )
      .get(...fuScope.params).c;

    const todayEnquiries = db
      .prepare(
        `SELECT COUNT(*) AS c FROM customer_enquiries WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .get(todayStart, todayEnd, ...scope.params).c;
    const todayPartners = db
      .prepare(
        `SELECT COUNT(*) AS c FROM partner_applications WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .get(todayStart, todayEnd, ...scope.params).c;
    const todayDrivers = db
      .prepare(
        `SELECT COUNT(*) AS c FROM driver_applications WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .get(todayStart, todayEnd, ...scope.params).c;
    const todayContacts = db
      .prepare(
        `SELECT COUNT(*) AS c FROM contact_submissions WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .get(todayStart, todayEnd, ...scope.params).c;
    const todaysSubmissions = todayEnquiries + todayPartners + todayDrivers + todayContacts;

    // Trend series (compute daily for last 14 days or date range, plus weekly & monthly rollups)
    const trendEnd = toDate || todayIst;
    let trendStart = fromDate;
    if (!trendStart) {
      const d = new Date(`${trendEnd}T00:00:00+05:30`);
      d.setDate(d.getDate() - 13);
      trendStart = toIstDateString(d);
    }

    const { startIso: rangeStart } = istDayBoundsUtc(trendStart);
    const { endIso: rangeEnd } = istDayBoundsUtc(trendEnd);

    const enqDates = db
      .prepare(
        `SELECT created_at FROM customer_enquiries WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .all(rangeStart, rangeEnd, ...scope.params);
    const prtDates = db
      .prepare(
        `SELECT created_at FROM partner_applications WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .all(rangeStart, rangeEnd, ...scope.params);
    const drvDates = db
      .prepare(
        `SELECT created_at FROM driver_applications WHERE is_archived = 0 AND created_at BETWEEN ? AND ? AND ${scope.clause}`
      )
      .all(rangeStart, rangeEnd, ...scope.params);

    const dailyMap = new Map();
    const cursor = new Date(`${trendStart}T00:00:00+05:30`);
    const endDt = new Date(`${trendEnd}T00:00:00+05:30`);
    let guard = 0;
    while (cursor <= endDt && guard < 90) {
      const key = toIstDateString(cursor);
      dailyMap.set(key, { date: key, enquiries: 0, partners: 0, drivers: 0 });
      cursor.setDate(cursor.getDate() + 1);
      guard++;
    }
    enqDates.forEach((r) => {
      const k = toIstDateString(r.created_at);
      if (dailyMap.has(k)) dailyMap.get(k).enquiries++;
    });
    prtDates.forEach((r) => {
      const k = toIstDateString(r.created_at);
      if (dailyMap.has(k)) dailyMap.get(k).partners++;
    });
    drvDates.forEach((r) => {
      const k = toIstDateString(r.created_at);
      if (dailyMap.has(k)) dailyMap.get(k).drivers++;
    });
    const dailyTrends = Array.from(dailyMap.values());

    // Weekly (last 8 weeks) & Monthly (last 6 months) rollups from all non-archived records
    const allEnqCreated = db
      .prepare(`SELECT created_at FROM customer_enquiries WHERE is_archived = 0 AND ${scope.clause}`)
      .all(...scope.params);
    const allPrtCreated = db
      .prepare(`SELECT created_at FROM partner_applications WHERE is_archived = 0 AND ${scope.clause}`)
      .all(...scope.params);
    const allDrvCreated = db
      .prepare(`SELECT created_at FROM driver_applications WHERE is_archived = 0 AND ${scope.clause}`)
      .all(...scope.params);

    const monthlyMap = new Map();
    const baseMonth = new Date(`${todayIst.slice(0, 7)}-01T00:00:00+05:30`);
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(baseMonth);
      dt.setMonth(dt.getMonth() - i);
      const ym = toIstDateString(dt).slice(0, 7);
      monthlyMap.set(ym, { date: ym, enquiries: 0, partners: 0, drivers: 0 });
    }
    const addToMonth = (rows, key) => {
      rows.forEach((r) => {
        const ym = toIstDateString(r.created_at).slice(0, 7);
        if (monthlyMap.has(ym)) monthlyMap.get(ym)[key]++;
      });
    };
    addToMonth(allEnqCreated, "enquiries");
    addToMonth(allPrtCreated, "partners");
    addToMonth(allDrvCreated, "drivers");

    const weeklyMap = new Map();
    for (let i = 7; i >= 0; i--) {
      const d = new Date(`${todayIst}T00:00:00+05:30`);
      d.setDate(d.getDate() - i * 7);
      const dayOfWeek = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - dayOfWeek);
      const wk = toIstDateString(d);
      weeklyMap.set(wk, { date: wk, enquiries: 0, partners: 0, drivers: 0 });
    }
    const getWeekStart = (iso) => {
      const dStr = toIstDateString(iso);
      const d = new Date(`${dStr}T00:00:00+05:30`);
      const dayOfWeek = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - dayOfWeek);
      return toIstDateString(d);
    };
    const addToWeek = (rows, key) => {
      rows.forEach((r) => {
        const wk = getWeekStart(r.created_at);
        if (weeklyMap.has(wk)) weeklyMap.get(wk)[key]++;
      });
    };
    addToWeek(allEnqCreated, "enquiries");
    addToWeek(allPrtCreated, "partners");
    addToWeek(allDrvCreated, "drivers");

    // Enquiry status distribution
    const enquiryStatusDistribution = db
      .prepare(
        `SELECT status, COUNT(*) AS count
         FROM customer_enquiries
         WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause}
         GROUP BY status
         ORDER BY count DESC`
      )
      .all(...scope.params, ...dateFilter.params);

    // District-wise submission distribution (top 10 active districts)
    const districtMap = new Map();
    const bumpDistrict = (rows, field) => {
      rows.forEach((r) => {
        const name = r.district || "Other";
        if (!districtMap.has(name)) {
          districtMap.set(name, { district: name, enquiries: 0, partners: 0, drivers: 0, total: 0 });
        }
        const entry = districtMap.get(name);
        entry[field] += r.count;
        entry.total += r.count;
      });
    };
    bumpDistrict(
      db
        .prepare(
          `SELECT district, COUNT(*) AS count FROM customer_enquiries WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause} GROUP BY district`
        )
        .all(...scope.params, ...dateFilter.params),
      "enquiries"
    );
    bumpDistrict(
      db
        .prepare(
          `SELECT district, COUNT(*) AS count FROM partner_applications WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause} GROUP BY district`
        )
        .all(...scope.params, ...dateFilter.params),
      "partners"
    );
    bumpDistrict(
      db
        .prepare(
          `SELECT district, COUNT(*) AS count FROM driver_applications WHERE is_archived = 0 AND ${scope.clause} AND ${dateFilter.clause} GROUP BY district`
        )
        .all(...scope.params, ...dateFilter.params),
      "drivers"
    );

    const districtDistribution = Array.from(districtMap.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    // Recent submissions (merged top 8 across modules)
    const recentEnq = db
      .prepare(
        `SELECT id, enquiry_code AS code, customer_name AS name, mobile, district, status, created_at, 'enquiry' AS module
         FROM customer_enquiries WHERE is_archived = 0 AND ${scope.clause} ORDER BY created_at DESC LIMIT 5`
      )
      .all(...scope.params);
    const recentPrt = db
      .prepare(
        `SELECT id, application_code AS code, applicant_name AS name, mobile, district, status, created_at, 'partner' AS module
         FROM partner_applications WHERE is_archived = 0 AND ${scope.clause} ORDER BY created_at DESC LIMIT 5`
      )
      .all(...scope.params);
    const recentDrv = db
      .prepare(
        `SELECT id, application_code AS code, full_name AS name, mobile, district, status, created_at, 'driver' AS module
         FROM driver_applications WHERE is_archived = 0 AND ${scope.clause} ORDER BY created_at DESC LIMIT 5`
      )
      .all(...scope.params);
    const recentCnt = db
      .prepare(
        `SELECT id, submission_code AS code, name, mobile, district, status, created_at, 'contact' AS module
         FROM contact_submissions WHERE is_archived = 0 AND ${scope.clause} ORDER BY created_at DESC LIMIT 5`
      )
      .all(...scope.params);

    const recentSubmissions = [...recentEnq, ...recentPrt, ...recentDrv, ...recentCnt]
      .sort((a, b) => (b.created_at > a.created_at ? 1 : -1))
      .slice(0, 8);

    // Follow-ups: upcoming & overdue
    const activeFollowUps = db
      .prepare(
        `SELECT f.*, u.full_name AS assigned_staff_name
         FROM follow_ups f
         LEFT JOIN admin_users u ON u.id = f.assigned_staff_id
         WHERE f.status NOT IN ('Completed', 'Cancelled', 'Rescheduled') AND ${buildRecordScope(user, "f").clause}
         ORDER BY f.follow_up_date ASC, f.follow_up_time ASC
         LIMIT 30`
      )
      .all(...buildRecordScope(user, "f").params)
      .map((f) => ({
        ...f,
        computed_status: computeFollowUpStatus(f.follow_up_date, f.status),
      }));

    const upcomingFollowUps = activeFollowUps
      .filter((f) => f.computed_status === "Upcoming" || f.computed_status === "Due Today")
      .slice(0, 6);
    const overdueFollowUps = activeFollowUps
      .filter((f) => f.computed_status === "Overdue")
      .slice(0, 6);

    // Recent administrative activities (Super Admin sees all, others see own/district-safe summary)
    let recentActivities = [];
    if (user.role === ADMIN_ROLES.SUPER_ADMIN) {
      recentActivities = db
        .prepare("SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 8")
        .all();
    } else {
      recentActivities = db
        .prepare("SELECT * FROM activity_logs WHERE admin_user_id = ? ORDER BY created_at DESC LIMIT 8")
        .all(user.id);
    }

    res.json({
      stats: {
        totalEnquiries,
        newEnquiries,
        pendingEnquiries,
        totalPartners,
        approvedPartners,
        totalDrivers,
        approvedDrivers,
        pendingFollowUps,
        todaysSubmissions,
        totalContacts,
      },
      trends: {
        daily: dailyTrends,
        weekly: Array.from(weeklyMap.values()),
        monthly: Array.from(monthlyMap.values()),
      },
      enquiryStatusDistribution,
      districtDistribution,
      recentSubmissions,
      upcomingFollowUps,
      overdueFollowUps,
      recentActivities,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
