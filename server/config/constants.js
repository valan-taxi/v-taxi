// Canonical master configuration for V TAXI Tamil Nadu

export const TAMIL_NADU_DISTRICTS = [
  { name: "Chennai", tamil: "சென்னை", type: "Corporate Office", code: "CHN" },
  { name: "Ariyalur", tamil: "அரியலூர்", type: "Branch Office", code: "ARY" },
  { name: "Chengalpattu", tamil: "செங்கல்பட்டு", type: "Branch Office", code: "CGL" },
  { name: "Coimbatore", tamil: "கோயம்புத்தூர்", type: "Branch Office", code: "CBE" },
  { name: "Cuddalore", tamil: "கடலூர்", type: "Branch Office", code: "CUD" },
  { name: "Dharmapuri", tamil: "தர்மபுரி", type: "Branch Office", code: "DMP" },
  { name: "Dindigul", tamil: "திண்டுக்கல்", type: "Branch Office", code: "DGL" },
  { name: "Erode", tamil: "ஈரோடு", type: "Branch Office", code: "ERD" },
  { name: "Kallakurichi", tamil: "கள்ளக்குறிச்சி", type: "Branch Office", code: "KLK" },
  { name: "Kancheepuram", tamil: "காஞ்சிபுரம்", type: "Branch Office", code: "KPM" },
  { name: "Kanniyakumari", tamil: "கன்னியாகுமரி", type: "Branch Office", code: "KKM" },
  { name: "Karur", tamil: "கரூர்", type: "Branch Office", code: "KRR" },
  { name: "Krishnagiri", tamil: "கிருஷ்ணகிரி", type: "Branch Office", code: "KRI" },
  { name: "Madurai", tamil: "மதுரை", type: "Branch Office", code: "MDU" },
  { name: "Mayiladuthurai", tamil: "மயிலாடுதுறை", type: "Branch Office", code: "MYL" },
  { name: "Nagapattinam", tamil: "நாகப்பட்டினம்", type: "Branch Office", code: "NGP" },
  { name: "Namakkal", tamil: "நாமக்கல்", type: "Branch Office", code: "NMK" },
  { name: "Nilgiris", tamil: "நீலகிரி", type: "Branch Office", code: "NLG" },
  { name: "Perambalur", tamil: "பெரம்பலூர்", type: "Branch Office", code: "PBL" },
  { name: "Pudukkottai", tamil: "புதுக்கோட்டை", type: "Branch Office", code: "PDK" },
  { name: "Ramanathapuram", tamil: "இராமநாதபுரம்", type: "Branch Office", code: "RMD" },
  { name: "Ranipet", tamil: "ராணிப்பேட்டை", type: "Branch Office", code: "RNP" },
  { name: "Salem", tamil: "சேலம்", type: "Branch Office", code: "SLM" },
  { name: "Sivaganga", tamil: "சிவகங்கை", type: "Branch Office", code: "SVG" },
  { name: "Tenkasi", tamil: "தென்காசி", type: "Branch Office", code: "TKS" },
  { name: "Thanjavur", tamil: "தஞ்சாவூர்", type: "Branch Office", code: "TNJ" },
  { name: "Theni", tamil: "தேனி", type: "Branch Office", code: "THN" },
  { name: "Thoothukudi", tamil: "தூத்துக்குடி", type: "Branch Office", code: "TTK" },
  { name: "Tiruchirappalli", tamil: "திருச்சிராப்பள்ளி", type: "Branch Office", code: "TRY" },
  { name: "Tirunelveli", tamil: "திருநெல்வேலி", type: "Branch Office", code: "TVL" },
  { name: "Tirupathur", tamil: "திருப்பத்தூர்", type: "Branch Office", code: "TPT" },
  { name: "Tiruppur", tamil: "திருப்பூர்", type: "Branch Office", code: "TPR" },
  { name: "Tiruvallur", tamil: "திருவள்ளூர்", type: "Branch Office", code: "TLR" },
  { name: "Tiruvannamalai", tamil: "திருவண்ணாமலை", type: "Branch Office", code: "TVM" },
  { name: "Tiruvarur", tamil: "திருவாரூர்", type: "Branch Office", code: "TVR" },
  { name: "Vellore", tamil: "வேலூர்", type: "Branch Office", code: "VLR" },
  { name: "Viluppuram", tamil: "விழுப்புரம்", type: "Branch Office", code: "VPM" },
  { name: "Virudhunagar", tamil: "விருதுநகர்", type: "Branch Office", code: "VNR" },
];

const DISTRICT_ALIAS_MAP = new Map([
  ["tiruchirappalli (trichy)", "Tiruchirappalli"],
  ["trichy", "Tiruchirappalli"],
  ["sivagangai", "Sivaganga"],
  ["villupuram", "Viluppuram"],
  ["kanchipuram", "Kancheepuram"],
  ["kanyakumari", "Kanniyakumari"],
  ["tuticorin", "Thoothukudi"],
]);

const CANONICAL_DISTRICT_LOOKUP = new Map(
  TAMIL_NADU_DISTRICTS.map((d) => [d.name.toLowerCase(), d.name])
);

export function normalizeDistrict(input = "") {
  const trimmed = String(input || "").trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (CANONICAL_DISTRICT_LOOKUP.has(lower)) {
    return CANONICAL_DISTRICT_LOOKUP.get(lower);
  }
  if (DISTRICT_ALIAS_MAP.has(lower)) {
    return DISTRICT_ALIAS_MAP.get(lower);
  }
  return trimmed;
}

export const DEFAULT_VEHICLE_CATEGORIES = [
  { name: "5-Seater Sedan", slug: "sedan", capacity: "4 Passengers + 1 Driver", sort_order: 1 },
  { name: "7-Seater SUV", slug: "suv", capacity: "6 Passengers + 1 Driver", sort_order: 2 },
  { name: "Premium SUV", slug: "premium-suv", capacity: "6-7 Passengers + 1 Chauffeur", sort_order: 3 },
  { name: "Tempo Traveller", slug: "tempo-traveller", capacity: "12 - 17 Seater", sort_order: 4 },
  { name: "Mixed fleet", slug: "mixed-fleet", capacity: "Multiple Categories", sort_order: 5 },
];

export const DEFAULT_SERVICE_TYPES = [
  { name: "One Way", slug: "one-way", sort_order: 1 },
  { name: "Round Trip", slug: "round-trip", sort_order: 2 },
  { name: "Local", slug: "local", sort_order: 3 },
  { name: "Airport Transfer", slug: "airport-transfer", sort_order: 4 },
  { name: "Railway Station Transfer", slug: "railway-transfer", sort_order: 5 },
  { name: "Family Travel", slug: "family-travel", sort_order: 6 },
  { name: "Business Travel", slug: "business-travel", sort_order: 7 },
  { name: "Pilgrimage & Temple Travel", slug: "pilgrimage", sort_order: 8 },
  { name: "Tour Package", slug: "tour-package", sort_order: 9 },
];

export const DEFAULT_SETTINGS = {
  company_name: "V TAXI",
  company_tagline: "The People's Choice",
  company_logo: "/images/brand/v-taxi-logo-clean-transparent.png",
  corporate_office_address: "Corporate Office, Chennai, Tamil Nadu, India",
  contact_number: "07358 233550",
  whatsapp_number: "917358233550",
  email_address: "support@vtaxi.co.in",
};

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

export const ADMIN_ROLES = {
  SUPER_ADMIN: "super_admin",
  BRANCH_ADMIN: "branch_admin",
  STAFF: "staff",
};
