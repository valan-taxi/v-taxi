import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  TAMIL_NADU_DISTRICTS,
  DEFAULT_VEHICLE_CATEGORIES,
  DEFAULT_SERVICE_TYPES,
  DEFAULT_SETTINGS,
  ADMIN_ROLES,
} from "../config/constants.js";
import { nowIso, toIstCompactDate } from "../utils/time.js";
import { hashPassword } from "../utils/security.js";

let dbInstance = null;

export function getDatabasePath() {
  const configured = process.env.DATABASE_PATH;
  if (configured) {
    return path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), "data/vtaxi.db");
}

export function getDb() {
  if (dbInstance) return dbInstance;
  const dbPath = getDatabasePath();
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  initSchema(db);
  seedMasterData(db);
  dbInstance = db;
  return db;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      mobile TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('super_admin', 'branch_admin', 'staff')),
      assigned_districts TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'suspended')),
      notification_preferences TEXT NOT NULL DEFAULT '{"enquiries":true,"partners":true,"drivers":true,"contacts":true,"followUps":true}',
      last_login_at TEXT,
      created_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      csrf_token TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      attempt_key TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      first_attempt_at INTEGER NOT NULL,
      locked_until INTEGER
    );

    CREATE TABLE IF NOT EXISTS districts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      tamil_name TEXT NOT NULL DEFAULT '',
      code TEXT NOT NULL DEFAULT '',
      office_type TEXT NOT NULL DEFAULT 'Branch Office',
      street_address TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicle_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      capacity TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enquiry_code TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT,
      district TEXT NOT NULL,
      pickup_location TEXT NOT NULL,
      drop_location TEXT NOT NULL,
      travel_date TEXT,
      travel_time TEXT,
      service_type TEXT,
      vehicle_category TEXT,
      passengers TEXT,
      message TEXT,
      enquiry_source TEXT NOT NULL DEFAULT 'Website Enquiry Form',
      consent INTEGER NOT NULL DEFAULT 1,
      assigned_staff_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'New',
      internal_remarks TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS partner_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_code TEXT NOT NULL UNIQUE,
      applicant_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT NOT NULL,
      district TEXT NOT NULL,
      cabs_declared INTEGER NOT NULL DEFAULT 0,
      cabs_verified INTEGER NOT NULL DEFAULT 0,
      cabs_onboarded INTEGER NOT NULL DEFAULT 0,
      vehicle_category TEXT,
      consent INTEGER NOT NULL DEFAULT 1,
      assigned_staff_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'New Application',
      verification_notes TEXT,
      rejection_reason TEXT,
      internal_remarks TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT,
      district TEXT NOT NULL,
      address TEXT,
      driving_experience TEXT,
      licence_number TEXT,
      preferred_vehicle_category TEXT,
      availability TEXT,
      consent INTEGER NOT NULL DEFAULT 1,
      assigned_staff_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'New Application',
      verification_remarks TEXT,
      approval_rejection_reason TEXT,
      interview_date TEXT,
      internal_remarks TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT,
      district TEXT,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      consent INTEGER NOT NULL DEFAULT 1,
      assigned_staff_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'New',
      internal_remarks TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      follow_up_code TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('Customer Enquiry', 'Fleet Partner', 'Driver Application', 'General Contact')),
      related_id INTEGER NOT NULL,
      related_code TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      district TEXT,
      follow_up_date TEXT NOT NULL,
      follow_up_time TEXT,
      assigned_staff_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      communication_method TEXT NOT NULL DEFAULT 'Phone Call',
      remarks TEXT,
      next_follow_up_date TEXT,
      status TEXT NOT NULL DEFAULT 'Upcoming',
      created_by INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS internal_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module TEXT NOT NULL CHECK(module IN ('enquiry', 'partner', 'driver', 'contact')),
      record_id INTEGER NOT NULL,
      admin_user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      admin_name TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module TEXT NOT NULL CHECK(module IN ('enquiry', 'partner', 'driver', 'contact', 'follow_up')),
      record_id INTEGER NOT NULL,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      reason TEXT,
      changed_by_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      changed_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_user_id INTEGER REFERENCES admin_users(id) ON DELETE CASCADE,
      district TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      module TEXT,
      record_id INTEGER,
      record_code TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      notification_id INTEGER NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
      admin_user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
      read_at TEXT NOT NULL,
      PRIMARY KEY (notification_id, admin_user_id)
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
      admin_name TEXT NOT NULL,
      admin_role TEXT NOT NULL,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      record_id INTEGER,
      record_code TEXT,
      previous_status TEXT,
      new_status TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_enquiries_district_status ON customer_enquiries(district, status, is_archived);
    CREATE INDEX IF NOT EXISTS idx_enquiries_created ON customer_enquiries(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_enquiries_mobile ON customer_enquiries(mobile);
    CREATE INDEX IF NOT EXISTS idx_enquiries_assigned ON customer_enquiries(assigned_staff_id);

    CREATE INDEX IF NOT EXISTS idx_partners_district_status ON partner_applications(district, status, is_archived);
    CREATE INDEX IF NOT EXISTS idx_partners_created ON partner_applications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_partners_mobile ON partner_applications(mobile);
    CREATE INDEX IF NOT EXISTS idx_partners_assigned ON partner_applications(assigned_staff_id);

    CREATE INDEX IF NOT EXISTS idx_drivers_district_status ON driver_applications(district, status, is_archived);
    CREATE INDEX IF NOT EXISTS idx_drivers_created ON driver_applications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_drivers_mobile ON driver_applications(mobile);
    CREATE INDEX IF NOT EXISTS idx_drivers_assigned ON driver_applications(assigned_staff_id);

    CREATE INDEX IF NOT EXISTS idx_contacts_status ON contact_submissions(status, is_archived);
    CREATE INDEX IF NOT EXISTS idx_contacts_created ON contact_submissions(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_contacts_assigned ON contact_submissions(assigned_staff_id);

    CREATE INDEX IF NOT EXISTS idx_followups_date_status ON follow_ups(follow_up_date, status);
    CREATE INDEX IF NOT EXISTS idx_followups_related ON follow_ups(category, related_id);
    CREATE INDEX IF NOT EXISTS idx_followups_assigned ON follow_ups(assigned_staff_id);

    CREATE INDEX IF NOT EXISTS idx_notes_module_record ON internal_notes(module, record_id);
    CREATE INDEX IF NOT EXISTS idx_history_module_record ON status_history(module, record_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON admin_sessions(expires_at);
  `);
}

function seedMasterData(db) {
  const now = nowIso();

  const insertDistrict = db.prepare(`
    INSERT OR IGNORE INTO districts (name, tamil_name, code, office_type, street_address, is_active, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, '', 1, ?, ?, ?)
  `);
  TAMIL_NADU_DISTRICTS.forEach((d, idx) => {
    insertDistrict.run(d.name, d.tamil, d.code, d.type, idx + 1, now, now);
  });

  const insertVehicle = db.prepare(`
    INSERT OR IGNORE INTO vehicle_categories (name, slug, capacity, is_active, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?, ?)
  `);
  DEFAULT_VEHICLE_CATEGORIES.forEach((v) => {
    insertVehicle.run(v.name, v.slug, v.capacity, v.sort_order, now, now);
  });

  const insertService = db.prepare(`
    INSERT OR IGNORE INTO service_types (name, slug, is_active, sort_order, created_at, updated_at)
    VALUES (?, ?, 1, ?, ?, ?)
  `);
  DEFAULT_SERVICE_TYPES.forEach((s) => {
    insertService.run(s.name, s.slug, s.sort_order, now, now);
  });

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, String(value), now);
  }

  // Optional env-driven initial Super Admin bootstrap (only when 0 admins exist)
  const adminCount = db.prepare("SELECT COUNT(*) AS count FROM admin_users").get().count;
  const initEmail = process.env.ADMIN_INITIAL_EMAIL?.trim();
  const initPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (adminCount === 0 && initEmail && initPassword && initPassword.length >= 8) {
    const initName = process.env.ADMIN_INITIAL_NAME?.trim() || "Super Administrator";
    const initMobile = process.env.ADMIN_INITIAL_MOBILE?.trim() || "7358233550";
    db.prepare(`
      INSERT INTO admin_users (
        user_code, full_name, email, mobile, password_hash, role,
        assigned_districts, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, '[]', 'active', ?, ?)
    `).run(
      "ADM-0001",
      initName,
      initEmail.toLowerCase(),
      initMobile,
      hashPassword(initPassword),
      ADMIN_ROLES.SUPER_ADMIN,
      now,
      now
    );
  }
}

/**
 * Generates a unique human-readable code like VT-ENQ-20261207-0001.
 */
export function generateRecordCode(db, table, column, prefix) {
  const datePart = toIstCompactDate(new Date());
  const likePattern = `${prefix}-${datePart}-%`;
  const row = db
    .prepare(`SELECT ${column} AS code FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(likePattern);

  let seq = 1;
  if (row?.code) {
    const tail = Number(String(row.code).split("-").pop());
    if (Number.isFinite(tail)) seq = tail + 1;
  }
  return `${prefix}-${datePart}-${String(seq).padStart(4, "0")}`;
}
