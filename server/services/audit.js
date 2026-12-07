import { nowIso } from "../utils/time.js";

export function logActivity(
  db,
  {
    adminUser = null,
    action,
    module,
    recordId = null,
    recordCode = null,
    previousStatus = null,
    newStatus = null,
    details = null,
    ipAddress = null,
  }
) {
  db.prepare(
    `INSERT INTO activity_logs (
      admin_user_id, admin_name, admin_role, action, module,
      record_id, record_code, previous_status, new_status, details, ip_address, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    adminUser?.id || null,
    adminUser?.full_name || "System",
    adminUser?.role || "system",
    action,
    module,
    recordId,
    recordCode,
    previousStatus,
    newStatus,
    details ? (typeof details === "string" ? details : JSON.stringify(details)) : null,
    ipAddress,
    nowIso()
  );
}

export function recordStatusChange(
  db,
  { module, recordId, previousStatus = null, newStatus, reason = null, adminUser = null }
) {
  db.prepare(
    `INSERT INTO status_history (
      module, record_id, previous_status, new_status, reason,
      changed_by_id, changed_by_name, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    module,
    recordId,
    previousStatus,
    newStatus,
    reason,
    adminUser?.id || null,
    adminUser?.full_name || "Website Visitor",
    nowIso()
  );
}

export function createNotification(
  db,
  {
    recipientUserId = null,
    district = null,
    type,
    title,
    message,
    module = null,
    recordId = null,
    recordCode = null,
  }
) {
  db.prepare(
    `INSERT INTO notifications (
      recipient_user_id, district, type, title, message,
      module, record_id, record_code, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    recipientUserId,
    district,
    type,
    title,
    message,
    module,
    recordId,
    recordCode,
    nowIso()
  );
}
