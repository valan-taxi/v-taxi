// Indian Standard Time (Asia/Kolkata, UTC+05:30) helpers

const IST_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;

export function nowIso() {
  return new Date().toISOString();
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata for a given Date or ISO string.
 */
export function toIstDateString(input = new Date()) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Returns YYYYMMDD in Asia/Kolkata (for readable reference IDs).
 */
export function toIstCompactDate(input = new Date()) {
  return toIstDateString(input).replace(/-/g, "");
}

/**
 * Returns UTC ISO bounds [startIso, endIso] covering a YYYY-MM-DD day in IST.
 */
export function istDayBoundsUtc(istDateStr) {
  const start = new Date(`${istDateStr}T00:00:00+05:30`);
  const end = new Date(`${istDateStr}T23:59:59.999+05:30`);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

/**
 * Formats an ISO timestamp for CSV / logs in Asia/Kolkata.
 */
export function formatIstDateTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Computes derived status for an active follow-up based on today's IST date.
 */
export function computeFollowUpStatus(followUpDate, currentStatus) {
  if (
    currentStatus === "Completed" ||
    currentStatus === "Cancelled" ||
    currentStatus === "Rescheduled"
  ) {
    return currentStatus;
  }
  const todayIst = toIstDateString(new Date());
  if (!followUpDate) return currentStatus || "Upcoming";
  if (followUpDate < todayIst) return "Overdue";
  if (followUpDate === todayIst) return "Due Today";
  return "Upcoming";
}
