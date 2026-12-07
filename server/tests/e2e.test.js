import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vtaxi-e2e-"));
process.env.DATABASE_PATH = path.join(tmpDir, "test.db");
process.env.NODE_ENV = "production";
process.env.COOKIE_SECURE = "false";
process.env.ADMIN_INITIAL_NAME = "Test Super Admin";
process.env.ADMIN_INITIAL_EMAIL = "super@vtaxi.co.in";
process.env.ADMIN_INITIAL_MOBILE = "9840012345";
process.env.ADMIN_INITIAL_PASSWORD = "SuperStrongPassword#2026";

const { createApp } = await import("../app.js");
const { closeDb, getDb } = await import("../db/database.js");

getDb();
const app = createApp();
const server = app.listen(0);
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

async function api(urlPath, { method = "GET", body, cookie = "", csrf = "" } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers["Cookie"] = cookie;
  if (csrf) headers["X-CSRF-Token"] = csrf;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return {
    status: res.status,
    headers: res.headers,
    setCookie: res.headers.get("set-cookie") || "",
    json,
    text,
  };
}

function extractCookie(setCookieHeader) {
  return setCookieHeader ? setCookieHeader.split(";")[0] : "";
}

test.after(() => {
  server.close();
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("Public meta, SEO headers, and all 38 Tamil Nadu districts", async () => {
  const meta = await api("/api/public/meta");
  assert.equal(meta.status, 200);
  assert.equal(meta.json.districts.length, 38);

  const adminHtml = await fetch(`${baseUrl}/admin/login`);
  assert.equal(adminHtml.status, 200);
  assert.match(adminHtml.headers.get("x-robots-tag") || "", /noindex/i);

  const publicHtml = await fetch(`${baseUrl}/partner`);
  assert.equal(publicHtml.status, 200);
  assert.equal(publicHtml.headers.get("x-robots-tag"), null);
});

test("Public form validation, spam trap, duplicate prevention & DB persistence", async () => {
  // Invalid mobile rejected
  const badMobile = await api("/api/public/enquiries", {
    method: "POST",
    body: {
      name: "Arun",
      mobile: "12345",
      pickupCity: "Chennai",
      destination: "Madurai",
      consent: true,
    },
  });
  assert.equal(badMobile.status, 400);

  // Honeypot rejected
  const spam = await api("/api/public/enquiries", {
    method: "POST",
    body: {
      name: "Bot",
      mobile: "9840099999",
      pickupCity: "Chennai",
      destination: "Madurai",
      consent: true,
      website_url: "https://spam.example.com",
    },
  });
  assert.equal(spam.status, 400);

  // Valid Enquiry in Chennai
  const enq1 = await api("/api/public/enquiries", {
    method: "POST",
    body: {
      name: "Karthik Raja",
      mobile: "+91 98400 11111",
      email: "karthik@example.com",
      pickupCity: "Chennai",
      destination: "Madurai",
      tripType: "One Way",
      preferredVehicle: "7-Seater SUV",
      passengers: "3-4 Passengers",
      consent: true,
    },
  });
  assert.equal(enq1.status, 201);
  assert.match(enq1.json.referenceCode, /^VT-ENQ-/);

  // Duplicate submission blocked
  const dup = await api("/api/public/enquiries", {
    method: "POST",
    body: {
      name: "Karthik Raja",
      mobile: "9840011111",
      pickupCity: "Chennai",
      destination: "Madurai",
      consent: true,
    },
  });
  assert.equal(dup.status, 409);

  // Valid Enquiry in Madurai
  const enq2 = await api("/api/public/enquiries", {
    method: "POST",
    body: {
      name: "Meena Sundaram",
      mobile: "9840022222",
      pickupCity: "Madurai",
      destination: "Rameswaram",
      consent: true,
    },
  });
  assert.equal(enq2.status, 201);

  // Valid Partner Application (with alias district normalization)
  const prt = await api("/api/public/partners", {
    method: "POST",
    body: {
      name: "Senthil Fleet",
      mobile: "9840033333",
      email: "senthil@example.com",
      city: "Tiruchirappalli (Trichy)",
      cabs: "4",
      vehicleType: "7-Seater SUV",
      consent: true,
    },
  });
  assert.equal(prt.status, 201);
  assert.match(prt.json.referenceCode, /^VT-PRT-/);

  // Valid Driver Application (Madurai)
  const drv = await api("/api/public/drivers", {
    method: "POST",
    body: {
      name: "Murugan S",
      mobile: "9840044444",
      city: "Madurai",
      licence: "TN58 20190001234",
      experience: "5+ years",
      consent: true,
    },
  });
  assert.equal(drv.status, 201);
  assert.match(drv.json.referenceCode, /^VT-DRV-/);

  // Valid Contact Submission
  const cnt = await api("/api/public/contacts", {
    method: "POST",
    body: {
      name: "Priya V",
      mobile: "9840055555",
      email: "priya@example.com",
      district: "Chennai",
      subject: "Corporate Tie-up",
      message: "Looking for monthly executive cabs in Chennai.",
      consent: true,
    },
  });
  assert.equal(cnt.status, 201);
  assert.match(cnt.json.referenceCode, /^VT-CNT-/);
});

test("Unauthorized blocking, rate limiting, Super Admin workflow, RBAC & CSV export", async () => {
  // Unauthenticated access blocked
  const unauth = await api("/api/admin/dashboard");
  assert.equal(unauth.status, 401);

  // Rate limiting on bad password (5 attempts -> 6th returns 429)
  for (let i = 0; i < 5; i++) {
    const fail = await api("/api/admin/auth/login", {
      method: "POST",
      body: { email: "attacker@example.com", password: "wrongpassword" },
    });
    assert.equal(fail.status, 401);
  }
  const locked = await api("/api/admin/auth/login", {
    method: "POST",
    body: { email: "attacker@example.com", password: "wrongpassword" },
  });
  assert.equal(locked.status, 429);

  // Super Admin login
  const login = await api("/api/admin/auth/login", {
    method: "POST",
    body: {
      email: "super@vtaxi.co.in",
      password: "SuperStrongPassword#2026",
    },
  });
  assert.equal(login.status, 200);
  const superCookie = extractCookie(login.setCookie);
  const superCsrf = login.json.csrfToken;
  assert.ok(superCookie && superCsrf);

  // CSRF check: mutating request without token must fail 403
  const noCsrf = await api("/api/admin/enquiries", {
    method: "POST",
    cookie: superCookie,
    body: { customer_name: "Test", mobile: "9840066666", district: "Chennai", pickup_location: "Chennai", drop_location: "Vellore" },
  });
  assert.equal(noCsrf.status, 403);

  // Dashboard reflects exact DB counts
  const dash = await api("/api/admin/dashboard", { cookie: superCookie });
  assert.equal(dash.status, 200);
  assert.equal(dash.json.stats.totalEnquiries, 2);
  assert.equal(dash.json.stats.totalPartners, 1);
  assert.equal(dash.json.stats.totalDrivers, 1);
  assert.equal(dash.json.stats.totalContacts, 1);

  // Partner verification & onboarded counts
  const partnersList = await api("/api/admin/partners", { cookie: superCookie });
  assert.equal(partnersList.json.items[0].district, "Tiruchirappalli");
  assert.equal(partnersList.json.partnerTotals.totalDeclared, 4);

  const partnerId = partnersList.json.items[0].id;
  const updPartner = await api(`/api/admin/partners/${partnerId}`, {
    method: "PATCH",
    cookie: superCookie,
    csrf: superCsrf,
    body: { status: "Onboarded", cabs_verified: 4, cabs_onboarded: 3 },
  });
  assert.equal(updPartner.status, 200);
  assert.equal(updPartner.json.record.cabs_onboarded, 3);

  // Follow-ups: schedule, complete & create_next without overwriting
  const enqList = await api("/api/admin/enquiries", { cookie: superCookie });
  const maduraiEnq = enqList.json.items.find((r) => r.district === "Madurai");
  assert.ok(maduraiEnq);

  const fu1 = await api("/api/admin/follow-ups", {
    method: "POST",
    cookie: superCookie,
    csrf: superCsrf,
    body: {
      category: "Customer Enquiry",
      related_id: maduraiEnq.id,
      follow_up_date: "2026-12-07",
      follow_up_time: "14:00",
      priority: "High",
      communication_method: "Phone Call",
      remarks: "Initial quotation call",
    },
  });
  assert.equal(fu1.status, 201);

  const fuUpdate = await api(`/api/admin/follow-ups/${fu1.json.followUp.id}`, {
    method: "PATCH",
    cookie: superCookie,
    csrf: superCsrf,
    body: {
      status: "Completed",
      remarks: "Customer asked to call tomorrow",
      create_next: true,
      next_follow_up_date: "2026-12-08",
      next_follow_up_time: "10:00",
      next_remarks: "Confirm booking",
    },
  });
  assert.equal(fuUpdate.status, 200);
  assert.ok(fuUpdate.json.nextFollowUp);

  const allFu = await api("/api/admin/follow-ups?view=all", { cookie: superCookie });
  assert.equal(allFu.json.total, 2);

  // Create Branch Admin (Madurai only) & Staff (Madurai only)
  const baRes = await api("/api/admin/users", {
    method: "POST",
    cookie: superCookie,
    csrf: superCsrf,
    body: {
      full_name: "Madurai Branch Admin",
      email: "madurai.admin@vtaxi.co.in",
      mobile: "9840077777",
      password: "BranchPassword#2026",
      role: "branch_admin",
      assigned_districts: ["Madurai"],
    },
  });
  assert.equal(baRes.status, 201);

  const staffRes = await api("/api/admin/users", {
    method: "POST",
    cookie: superCookie,
    csrf: superCsrf,
    body: {
      full_name: "Madurai Staff",
      email: "madurai.staff@vtaxi.co.in",
      mobile: "9840088888",
      password: "StaffPassword#2026",
      role: "staff",
      assigned_districts: ["Madurai"],
    },
  });
  assert.equal(staffRes.status, 201);
  const staffId = staffRes.json.user.id;

  // Assign Madurai enquiry to Madurai Staff
  const assignRes = await api(`/api/admin/enquiries/${maduraiEnq.id}`, {
    method: "PATCH",
    cookie: superCookie,
    csrf: superCsrf,
    body: { assigned_staff_id: staffId, status: "Contacted" },
  });
  assert.equal(assignRes.status, 200);

  // Log in as Branch Admin -> sees ONLY Madurai records, blocked from /settings PATCH and /delete
  const baLogin = await api("/api/admin/auth/login", {
    method: "POST",
    body: { email: "madurai.admin@vtaxi.co.in", password: "BranchPassword#2026" },
  });
  const baCookie = extractCookie(baLogin.setCookie);
  const baCsrf = baLogin.json.csrfToken;

  const baEnq = await api("/api/admin/enquiries", { cookie: baCookie });
  assert.equal(baEnq.json.total, 1);
  assert.equal(baEnq.json.items[0].district, "Madurai");

  const baSettingsBlocked = await api("/api/admin/settings", {
    method: "PATCH",
    cookie: baCookie,
    csrf: baCsrf,
    body: { company_name: "Hacked" },
  });
  assert.equal(baSettingsBlocked.status, 403);

  // Log in as Staff -> sees ONLY assigned enquiry, blocked from /users & /activity-logs & partner approval
  const stLogin = await api("/api/admin/auth/login", {
    method: "POST",
    body: { email: "madurai.staff@vtaxi.co.in", password: "StaffPassword#2026" },
  });
  const stCookie = extractCookie(stLogin.setCookie);
  const stCsrf = stLogin.json.csrfToken;

  const stEnq = await api("/api/admin/enquiries", { cookie: stCookie });
  assert.equal(stEnq.json.total, 1);
  const stUsersBlocked = await api("/api/admin/users", { cookie: stCookie });
  assert.equal(stUsersBlocked.status, 403);
  const stLogsBlocked = await api("/api/admin/activity-logs", { cookie: stCookie });
  assert.equal(stLogsBlocked.status, 403);

  // District reports & CSV export
  const distReport = await api("/api/admin/reports/districts", { cookie: superCookie });
  assert.equal(distReport.status, 200);
  assert.equal(distReport.json.districts.length, 38);
  const trichy = distReport.json.districts.find((d) => d.name === "Tiruchirappalli");
  assert.equal(trichy.declared_vehicles, 4);
  assert.equal(trichy.onboarded_vehicles, 3);

  const csvExport = await api("/api/admin/reports/export", { cookie: superCookie });
  assert.equal(csvExport.status, 200);
  assert.match(csvExport.text, /Karthik Raja/);
  assert.match(csvExport.text, /Senthil Fleet/);

  // Notifications & Activity Logs
  const notifs = await api("/api/admin/notifications", { cookie: superCookie });
  assert.equal(notifs.status, 200);
  assert.ok(notifs.json.unreadCount >= 4);

  const readAll = await api("/api/admin/notifications/read-all", {
    method: "POST",
    cookie: superCookie,
    csrf: superCsrf,
  });
  assert.equal(readAll.status, 200);

  const logs = await api("/api/admin/activity-logs", { cookie: superCookie });
  assert.equal(logs.status, 200);
  assert.ok(logs.json.total >= 5);
});
