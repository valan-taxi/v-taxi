export const TN_DISTRICTS = [
  "Ariyalur",
  "Chengalpattu",
  "Chennai",
  "Coimbatore",
  "Cuddalore",
  "Dharmapuri",
  "Dindigul",
  "Erode",
  "Kallakurichi",
  "Kancheepuram",
  "Kanniyakumari",
  "Karur",
  "Krishnagiri",
  "Madurai",
  "Mayiladuthurai",
  "Nagapattinam",
  "Namakkal",
  "Nilgiris",
  "Perambalur",
  "Pudukkottai",
  "Ramanathapuram",
  "Ranipet",
  "Salem",
  "Sivaganga",
  "Tenkasi",
  "Thanjavur",
  "Theni",
  "Thoothukudi",
  "Tiruchirappalli",
  "Tirunelveli",
  "Tirupathur",
  "Tiruppur",
  "Tiruvallur",
  "Tiruvannamalai",
  "Tiruvarur",
  "Vellore",
  "Viluppuram",
  "Virudhunagar",
];

export const ENQUIRY_STATUSES = [
  "New",
  "Contacted",
  "Follow-up Required",
  "Quotation Shared",
  "Confirmed",
  "Completed",
  "Cancelled",
  "Closed",
];

export const PARTNER_STATUSES = [
  "New Application",
  "Contacted",
  "Verification Pending",
  "Document Verification",
  "Approved",
  "Onboarded",
  "On Hold",
  "Rejected",
];

export const DRIVER_STATUSES = [
  "New Application",
  "Contacted",
  "Verification Pending",
  "Document Verification",
  "Interview Scheduled",
  "Approved",
  "Onboarded",
  "On Hold",
  "Rejected",
];

export const CONTACT_STATUSES = [
  "New",
  "Read",
  "Contacted",
  "Resolved",
  "Closed",
];

export const FOLLOW_UP_CATEGORIES = [
  "Customer Enquiry",
  "Fleet Partner",
  "Driver Application",
  "General Contact",
];

export const FOLLOW_UP_STATUSES = [
  "Upcoming",
  "Due Today",
  "Overdue",
  "Completed",
  "Rescheduled",
  "Cancelled",
];

export const FOLLOW_UP_PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export const COMMUNICATION_METHODS = [
  "Phone Call",
  "WhatsApp",
  "Email",
  "In-Person",
];

export const VEHICLE_CATEGORY_OPTIONS = [
  "5-Seater Sedan",
  "7-Seater SUV",
  "Premium SUV",
  "Tempo Traveller",
  "Sedan",
  "Mixed fleet",
];

export const ROLE_LABELS = {
  super_admin: "Super Admin",
  branch_admin: "Branch Admin",
  staff: "Staff",
};

export const STATUS_STYLES = {
  New: "bg-blue-50 text-blue-700 border-blue-200",
  "New Application": "bg-blue-50 text-blue-700 border-blue-200",
  Read: "bg-slate-100 text-slate-700 border-slate-200",
  Contacted: "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Follow-up Required": "bg-amber-50 text-amber-700 border-amber-200",
  "Verification Pending": "bg-amber-50 text-amber-700 border-amber-200",
  "Document Verification": "bg-purple-50 text-purple-700 border-purple-200",
  "Interview Scheduled": "bg-cyan-50 text-cyan-700 border-cyan-200",
  "Quotation Shared": "bg-violet-50 text-violet-700 border-violet-200",
  Confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Onboarded: "bg-teal-50 text-teal-700 border-teal-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On Hold": "bg-orange-50 text-orange-700 border-orange-200",
  Rescheduled: "bg-amber-50 text-amber-700 border-amber-200",
  Upcoming: "bg-sky-50 text-sky-700 border-sky-200",
  "Due Today": "bg-amber-50 text-amber-800 border-amber-300",
  Overdue: "bg-red-50 text-red-700 border-red-200",
  Cancelled: "bg-slate-100 text-slate-500 border-slate-200",
  Closed: "bg-slate-100 text-slate-600 border-slate-200",
  Rejected: "bg-red-50 text-red-700 border-red-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
  suspended: "bg-red-50 text-red-700 border-red-200",
};

export function formatIstDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatIstDate(isoOrDate) {
  if (!isoOrDate) return "—";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)
    ? new Date(`${isoOrDate}T00:00:00+05:30`)
    : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function todayIst() {
  const shifted = new Date(Date.now() + 330 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function daysAgoIst(days) {
  const shifted = new Date(Date.now() + 330 * 60 * 1000 - days * 86400 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function whatsappUrl(mobile, text = "") {
  const digits = String(mobile || "").replace(/\D/g, "");
  const full = digits.length === 10 ? `91${digits}` : digits;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${full}${q}`;
}
