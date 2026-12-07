import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { closeDb, getDb } from "./db/database.js";
import { ADMIN_ROLES } from "./config/constants.js";
import {
  cleanText,
  hashPassword,
  isValidEmail,
  isValidIndianMobile,
  normalizeMobile,
} from "./utils/security.js";
import { nowIso } from "./utils/time.js";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const db = getDb();

  let fullName = cleanText(args.name || process.env.ADMIN_INITIAL_NAME || "", 120);
  let email = cleanText(args.email || process.env.ADMIN_INITIAL_EMAIL || "", 160).toLowerCase();
  let mobile = normalizeMobile(args.mobile || process.env.ADMIN_INITIAL_MOBILE || "");
  let password = String(args.password || process.env.ADMIN_INITIAL_PASSWORD || "");

  if (!fullName || !email || !mobile || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      console.log("\n=== V TAXI Super Admin Setup ===\n");
      if (!fullName) fullName = cleanText(await rl.question("Full Name: "), 120);
      if (!email) email = cleanText(await rl.question("Email Address: "), 160).toLowerCase();
      if (!mobile) mobile = normalizeMobile(await rl.question("10-digit Mobile Number: "));
      if (!password) password = await rl.question("Password (min 8 characters): ");
    } finally {
      rl.close();
    }
  }

  if (!fullName || fullName.length < 2) {
    throw new Error("Invalid full name.");
  }
  if (!isValidEmail(email)) {
    throw new Error("Invalid email address.");
  }
  if (!isValidIndianMobile(mobile)) {
    throw new Error("Invalid 10-digit Indian mobile number.");
  }
  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }

  const now = nowIso();
  const existing = db
    .prepare("SELECT id, user_code FROM admin_users WHERE email = ? COLLATE NOCASE")
    .get(email);

  if (existing) {
    db.prepare(
      `UPDATE admin_users
       SET full_name = ?, mobile = ?, password_hash = ?, role = ?, status = 'active', updated_at = ?
       WHERE id = ?`
    ).run(fullName, mobile, hashPassword(password), ADMIN_ROLES.SUPER_ADMIN, now, existing.id);
    console.log(`\nUpdated Super Admin account: ${email} (${existing.user_code})`);
  } else {
    const last = db.prepare("SELECT id FROM admin_users ORDER BY id DESC LIMIT 1").get();
    const userCode = `ADM-${String((last?.id || 0) + 1).padStart(4, "0")}`;
    db.prepare(
      `INSERT INTO admin_users (
        user_code, full_name, email, mobile, password_hash, role,
        assigned_districts, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, '[]', 'active', ?, ?)`
    ).run(
      userCode,
      fullName,
      email,
      mobile,
      hashPassword(password),
      ADMIN_ROLES.SUPER_ADMIN,
      now,
      now
    );
    console.log(`\nCreated Super Admin account: ${email} (${userCode})`);
  }

  closeDb();
}

main().catch((err) => {
  console.error("Setup failed:", err.message);
  closeDb();
  process.exit(1);
});
