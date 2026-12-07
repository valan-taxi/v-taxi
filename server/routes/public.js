import { Router } from "express";
import { getDb, generateRecordCode } from "../db/database.js";
import { normalizeDistrict } from "../config/constants.js";
import { publicFormRateLimit } from "../middleware/rateLimit.js";
import {
  cleanOptionalText,
  cleanText,
  isValidEmail,
  isValidIndianMobile,
  normalizeMobile,
} from "../utils/security.js";
import { nowIso } from "../utils/time.js";
import { createNotification, recordStatusChange } from "../services/audit.js";

const router = Router();

function checkHoneypot(body) {
  return Boolean(body?.website_url || body?.hp_field || body?.fax_number);
}

router.get("/meta", (req, res) => {
  const db = getDb();
  const districts = db
    .prepare(
      "SELECT id, name, tamil_name, code, office_type, street_address FROM districts WHERE is_active = 1 ORDER BY sort_order ASC, name ASC"
    )
    .all();
  const vehicleCategories = db
    .prepare(
      "SELECT id, name, slug, capacity FROM vehicle_categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"
    )
    .all();
  const serviceTypes = db
    .prepare(
      "SELECT id, name, slug FROM service_types WHERE is_active = 1 ORDER BY sort_order ASC, id ASC"
    )
    .all();
  const settingRows = db.prepare("SELECT key, value FROM settings").all();
  const settings = Object.fromEntries(settingRows.map((r) => [r.key, r.value]));

  res.json({
    districts,
    vehicleCategories,
    serviceTypes,
    company: {
      name: settings.company_name || "V TAXI",
      tagline: settings.company_tagline || "The People's Choice",
      contactNumber: settings.contact_number || "07358 233550",
      whatsappNumber: settings.whatsapp_number || "917358233550",
      emailAddress: settings.email_address || "support@vtaxi.co.in",
      corporateOfficeAddress:
        settings.corporate_office_address || "Corporate Office, Chennai, Tamil Nadu, India",
    },
  });
});

// 1. Customer Enquiry Submission (EnquiryForm & EnquiryModal)
router.post("/enquiries", publicFormRateLimit(), (req, res, next) => {
  try {
    const body = req.body || {};
    if (checkHoneypot(body)) {
      return res.status(400).json({ error: "Invalid submission." });
    }

    const customerName = cleanText(body.name || body.customer_name, 120);
    const mobile = normalizeMobile(body.mobile || "");
    const email = cleanOptionalText(body.email, 160);
    const pickupLocation = cleanText(body.pickupCity || body.pickup_location, 150);
    const dropLocation = cleanText(body.destination || body.drop_location, 150);
    const district = normalizeDistrict(body.district || pickupLocation || "Chennai");
    const travelDate = cleanOptionalText(body.travelDate || body.travel_date, 30);
    const travelTime = cleanOptionalText(body.travelTime || body.travel_time, 30);
    const serviceType = cleanOptionalText(body.tripType || body.service_type, 100);
    const vehicleCategory = cleanOptionalText(
      body.preferredVehicle || body.vehicle_category,
      100
    );
    const passengers = cleanOptionalText(body.passengers, 60);
    const message = cleanOptionalText(body.message, 2000);
    const enquirySource = cleanText(body.source || body.enquiry_source || "Website Enquiry Form", 80);
    const consent = body.consent === true || body.consent === 1 || body.consent === "true";

    if (!customerName || customerName.length < 2) {
      return res.status(400).json({ error: "Please enter a valid full name." });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number." });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!pickupLocation || !dropLocation) {
      return res.status(400).json({ error: "Pickup city and destination are required." });
    }
    if (!consent) {
      return res.status(400).json({ error: "Consent is required to submit an enquiry." });
    }

    const db = getDb();
    const cutoff = new Date(Date.now() - 90 * 1000).toISOString();
    const duplicate = db
      .prepare(
        `SELECT id, enquiry_code FROM customer_enquiries
         WHERE mobile = ? AND pickup_location = ? AND drop_location = ? AND created_at >= ?
         ORDER BY id DESC LIMIT 1`
      )
      .get(mobile, pickupLocation, dropLocation, cutoff);

    if (duplicate) {
      return res.status(409).json({
        error: `We already received your enquiry (Reference: ${duplicate.enquiry_code}). Our team will contact you shortly.`,
        referenceCode: duplicate.enquiry_code,
      });
    }

    const now = nowIso();
    const code = generateRecordCode(db, "customer_enquiries", "enquiry_code", "VT-ENQ");

    const info = db
      .prepare(
        `INSERT INTO customer_enquiries (
          enquiry_code, customer_name, mobile, email, district,
          pickup_location, drop_location, travel_date, travel_time,
          service_type, vehicle_category, passengers, message,
          enquiry_source, consent, status, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'New', 0, ?, ?)`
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
        now,
        now
      );

    const recordId = Number(info.lastInsertRowid);
    recordStatusChange(db, {
      module: "enquiry",
      recordId,
      previousStatus: null,
      newStatus: "New",
      reason: "Submitted from public website",
    });

    createNotification(db, {
      district,
      type: "new_enquiry",
      title: `New Customer Enquiry (${code})`,
      message: `${customerName} (${mobile}) — ${pickupLocation} → ${dropLocation}`,
      module: "enquiry",
      recordId,
      recordCode: code,
    });

    return res.status(201).json({
      success: true,
      referenceCode: code,
      status: "New",
      message: "Enquiry saved successfully.",
    });
  } catch (err) {
    next(err);
  }
});

// 2. Fleet Partner Application (/partner)
router.post("/partners", publicFormRateLimit(), (req, res, next) => {
  try {
    const body = req.body || {};
    if (checkHoneypot(body)) {
      return res.status(400).json({ error: "Invalid submission." });
    }

    const applicantName = cleanText(body.name || body.applicant_name, 120);
    const mobile = normalizeMobile(body.mobile || "");
    const email = cleanText(body.email, 160);
    const district = normalizeDistrict(body.city || body.district || "");
    const cabsRaw = body.cabs ?? body.cabs_declared ?? "";
    const cabsDeclared = cabsRaw === "" || cabsRaw == null ? 0 : Number(cabsRaw);
    const vehicleCategory = cleanOptionalText(
      body.vehicleType || body.vehicle_category,
      100
    );
    const consent = body.consent === true || body.consent === 1 || body.consent === "true";

    if (!applicantName || applicantName.length < 2) {
      return res.status(400).json({ error: "Please enter your full name." });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!district) {
      return res.status(400).json({ error: "Please select your district." });
    }
    if (!Number.isInteger(cabsDeclared) || cabsDeclared < 0 || cabsDeclared > 500) {
      return res.status(400).json({ error: "Number of cabs must be between 0 and 500." });
    }
    if (!consent) {
      return res.status(400).json({ error: "Consent is required to submit your application." });
    }

    const db = getDb();
    const cutoff = new Date(Date.now() - 90 * 1000).toISOString();
    const duplicate = db
      .prepare(
        `SELECT id, application_code FROM partner_applications
         WHERE mobile = ? AND district = ? AND created_at >= ?
         ORDER BY id DESC LIMIT 1`
      )
      .get(mobile, district, cutoff);

    if (duplicate) {
      return res.status(409).json({
        error: `Your partner application was already received (Reference: ${duplicate.application_code}).`,
        referenceCode: duplicate.application_code,
      });
    }

    const now = nowIso();
    const code = generateRecordCode(db, "partner_applications", "application_code", "VT-PRT");

    const info = db
      .prepare(
        `INSERT INTO partner_applications (
          application_code, applicant_name, mobile, email, district,
          cabs_declared, cabs_verified, cabs_onboarded, vehicle_category,
          consent, status, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, 1, 'New Application', 0, ?, ?)`
      )
      .run(
        code,
        applicantName,
        mobile,
        email,
        district,
        cabsDeclared,
        vehicleCategory,
        now,
        now
      );

    const recordId = Number(info.lastInsertRowid);
    recordStatusChange(db, {
      module: "partner",
      recordId,
      previousStatus: null,
      newStatus: "New Application",
      reason: "Submitted from Become a Partner page",
    });

    createNotification(db, {
      district,
      type: "new_partner",
      title: `New Partner Application (${code})`,
      message: `${applicantName} (${district}) — ${cabsDeclared || 0} cab(s) declared`,
      module: "partner",
      recordId,
      recordCode: code,
    });

    return res.status(201).json({
      success: true,
      referenceCode: code,
      status: "New Application",
      message: "Partner application submitted successfully.",
    });
  } catch (err) {
    next(err);
  }
});

// 3. Driver Application (/driver)
router.post("/drivers", publicFormRateLimit(), (req, res, next) => {
  try {
    const body = req.body || {};
    if (checkHoneypot(body)) {
      return res.status(400).json({ error: "Invalid submission." });
    }

    const fullName = cleanText(body.name || body.full_name, 120);
    const mobile = normalizeMobile(body.mobile || "");
    const email = cleanOptionalText(body.email, 160);
    const district = normalizeDistrict(body.city || body.district || "");
    const licenceNumber = cleanOptionalText(
      String(body.licence || body.licence_number || "").toUpperCase(),
      40
    );
    const drivingExperience = cleanOptionalText(
      body.experience || body.driving_experience,
      60
    );
    const address = cleanOptionalText(body.address, 400);
    const preferredVehicleCategory = cleanOptionalText(
      body.preferred_vehicle_category,
      100
    );
    const availability = cleanOptionalText(body.availability, 80);
    const consent = body.consent === true || body.consent === 1 || body.consent === "true";

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: "Please enter your full name." });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number." });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!district) {
      return res.status(400).json({ error: "Please select your district." });
    }
    if (licenceNumber) {
      const compactLic = licenceNumber.replace(/[\s-]/g, "");
      if (!/^[A-Za-z0-9/]{8,20}$/.test(compactLic)) {
        return res.status(400).json({ error: "Please enter a valid driving licence number." });
      }
    }
    if (!consent) {
      return res.status(400).json({ error: "Consent is required to submit your application." });
    }

    const db = getDb();
    const cutoff = new Date(Date.now() - 90 * 1000).toISOString();
    const duplicate = db
      .prepare(
        `SELECT id, application_code FROM driver_applications
         WHERE mobile = ? AND district = ? AND created_at >= ?
         ORDER BY id DESC LIMIT 1`
      )
      .get(mobile, district, cutoff);

    if (duplicate) {
      return res.status(409).json({
        error: `Your driver application was already received (Reference: ${duplicate.application_code}).`,
        referenceCode: duplicate.application_code,
      });
    }

    const now = nowIso();
    const code = generateRecordCode(db, "driver_applications", "application_code", "VT-DRV");

    const info = db
      .prepare(
        `INSERT INTO driver_applications (
          application_code, full_name, mobile, email, district, address,
          driving_experience, licence_number, preferred_vehicle_category,
          availability, consent, status, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'New Application', 0, ?, ?)`
      )
      .run(
        code,
        fullName,
        mobile,
        email,
        district,
        address,
        drivingExperience,
        licenceNumber,
        preferredVehicleCategory,
        availability,
        now,
        now
      );

    const recordId = Number(info.lastInsertRowid);
    recordStatusChange(db, {
      module: "driver",
      recordId,
      previousStatus: null,
      newStatus: "New Application",
      reason: "Submitted from Become a Driver page",
    });

    createNotification(db, {
      district,
      type: "new_driver",
      title: `New Driver Application (${code})`,
      message: `${fullName} (${district}) — Licence: ${licenceNumber || "Not provided"}`,
      module: "driver",
      recordId,
      recordCode: code,
    });

    return res.status(201).json({
      success: true,
      referenceCode: code,
      status: "New Application",
      message: "Driver application submitted successfully.",
    });
  } catch (err) {
    next(err);
  }
});

// 4. General Contact Submission
router.post("/contacts", publicFormRateLimit(), (req, res, next) => {
  try {
    const body = req.body || {};
    if (checkHoneypot(body)) {
      return res.status(400).json({ error: "Invalid submission." });
    }

    const name = cleanText(body.name, 120);
    const mobile = normalizeMobile(body.mobile || "");
    const email = cleanOptionalText(body.email, 160);
    const district = normalizeDistrict(body.district || "Chennai") || "Chennai";
    const subject = cleanText(body.subject, 200);
    const message = cleanText(body.message, 2500);
    const consent = body.consent === true || body.consent === 1 || body.consent === "true";

    if (!name || name.length < 2) {
      return res.status(400).json({ error: "Please enter your name." });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: "Please enter a valid 10-digit Indian mobile number." });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (!subject || subject.length < 3) {
      return res.status(400).json({ error: "Please enter a subject." });
    }
    if (!message || message.length < 5) {
      return res.status(400).json({ error: "Please enter your message." });
    }
    if (!consent) {
      return res.status(400).json({ error: "Consent is required to submit your message." });
    }

    const db = getDb();
    const cutoff = new Date(Date.now() - 90 * 1000).toISOString();
    const duplicate = db
      .prepare(
        `SELECT id, submission_code FROM contact_submissions
         WHERE mobile = ? AND subject = ? AND created_at >= ?
         ORDER BY id DESC LIMIT 1`
      )
      .get(mobile, subject, cutoff);

    if (duplicate) {
      return res.status(409).json({
        error: `Your message was already received (Reference: ${duplicate.submission_code}).`,
        referenceCode: duplicate.submission_code,
      });
    }

    const now = nowIso();
    const code = generateRecordCode(db, "contact_submissions", "submission_code", "VT-CNT");

    const info = db
      .prepare(
        `INSERT INTO contact_submissions (
          submission_code, name, mobile, email, district, subject, message,
          consent, status, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'New', 0, ?, ?)`
      )
      .run(code, name, mobile, email, district, subject, message, now, now);

    const recordId = Number(info.lastInsertRowid);
    recordStatusChange(db, {
      module: "contact",
      recordId,
      previousStatus: null,
      newStatus: "New",
      reason: "Submitted from Contact form",
    });

    createNotification(db, {
      district,
      type: "new_contact",
      title: `New Contact Submission (${code})`,
      message: `${name} (${mobile}) — ${subject}`,
      module: "contact",
      recordId,
      recordCode: code,
    });

    return res.status(201).json({
      success: true,
      referenceCode: code,
      status: "New",
      message: "Message sent successfully.",
    });
  } catch (err) {
    next(err);
  }
});

export default router;
