import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Driver from "../models/Driver.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { createSessionToken } from "../utils/adminToken.js";
import { hashPassword } from "../utils/password.js";
import { discardUpload, readUpload, saveUpload } from "../utils/storage.js";
import { field, parse, routeId, z } from "../utils/validate.js";
import { insideServiceArea } from "./maps.js";
import { driverDashboard, withdrawOfferFrom } from "./taxiDispatch.js";
import { DRIVER_ON_RIDE } from "../models/TaxiBooking.js";
import { isIsoDate, todayInNepal } from "../../../lib/format.js";

/*
 * Driver accounts: self-registration (pending until an administrator approves the driver and their documents),
 * profile and vehicle details, private document uploads, going online/offline and sharing location.
 * Changing licence or vehicle details sends an approved driver back to review.
 */

const DOCUMENT_AREA = "driver-documents";
export const DOCUMENT_TYPES = ["driving_license", "vehicle_registration", "insurance", "identity", "vehicle_photo", "other"];
const REQUIRED_DOCUMENTS = ["driving_license", "vehicle_registration"];
const VEHICLE_NUMBER = /^[\p{L}\p{N} -]{3,40}$/u;

async function inTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

const futureDate = z
  .string({ error: "Enter the licence expiry date." })
  .refine(isIsoDate, "Enter the licence expiry date.")
  .refine((value) => value > todayInNepal(), "The licence has expired. Renew it before registering.");

const vehicleFields = {
  licenseNumber: field.text("your driving licence number", 4, 40),
  licenseExpiry: futureDate,
  vehicleTypeId: field.id,
  vehicleNumber: z
    .string({ error: "Enter the vehicle registration number." })
    .trim()
    .toUpperCase()
    .regex(VEHICLE_NUMBER, "Enter the vehicle registration number as shown on the plate."),
  vehicleModel: field.optionalText("The vehicle model", 100),
  vehicleColor: field.optionalText("The vehicle colour", 40),
};

const registerSchema = z.object({
  fullName: field.fullName,
  email: field.email,
  password: field.password,
  phone: field.phone,
  ...vehicleFields,
});

async function assertVehicle(connection, vehicleTypeId, vehicleNumber, exceptDriverId = 0) {
  const [types] = await connection.execute("SELECT id FROM taxi_vehicle_types WHERE id = ? AND status = 'active'", [vehicleTypeId]);
  if (!types.length) throw new HttpError(400, "Choose one of Tripzo’s vehicle types.");
  const [taken] = await connection.execute(
    "SELECT id FROM taxi_drivers WHERE UPPER(vehicle_number) = ? AND id <> ? AND approval_status <> 'rejected' LIMIT 1",
    [vehicleNumber, exceptDriverId],
  );
  if (taken.length) throw new HttpError(409, "This vehicle is already registered with another driver.");
}

export async function registerDriver(input) {
  const data = parse(registerSchema, input);
  const passwordHash = await hashPassword(data.password);
  try {
    const userId = await inTransaction(async (connection) => {
      await assertVehicle(connection, data.vehicleTypeId, data.vehicleNumber);
      const id = await User.create({ fullName: data.fullName, email: data.email, passwordHash, phone: data.phone, role: "driver" }, connection);
      await Driver.create(connection, {
        userId: id,
        fullName: data.fullName,
        phone: data.phone,
        licenseNumber: data.licenseNumber,
        licenseExpiry: data.licenseExpiry,
        vehicleTypeId: data.vehicleTypeId,
        vehicleNumber: data.vehicleNumber,
        vehicleModel: data.vehicleModel,
        vehicleColor: data.vehicleColor,
      });
      return id;
    });
    const user = await User.findById(userId);
    return { token: createSessionToken(user), user: { id: Number(user.id), fullName: user.fullName, email: user.email, role: "driver" } };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "An account with this email already exists.");
    throw error;
  }
}

const profileSchema = z.object({
  fullName: field.fullName,
  phone: field.phone,
  ...vehicleFields,
});

/** Contact details change freely; licence or vehicle changes need a new review before the next ride. */
export async function updateDriverProfile(userId, input) {
  const data = parse(profileSchema, input);
  await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT id, license_number AS licenseNumber, DATE_FORMAT(license_expiry, '%Y-%m-%d') AS licenseExpiry, vehicle_type_id AS vehicleTypeId,
              UPPER(vehicle_number) AS vehicleNumber, approval_status AS approvalStatus, current_booking_id AS currentBookingId
       FROM taxi_drivers WHERE user_id = ? FOR UPDATE`,
      [userId],
    );
    const driver = rows[0];
    if (!driver) throw new HttpError(404, "Complete your driver registration first.");
    const needsReview =
      driver.licenseNumber !== data.licenseNumber ||
      driver.licenseExpiry !== data.licenseExpiry ||
      Number(driver.vehicleTypeId) !== data.vehicleTypeId ||
      driver.vehicleNumber !== data.vehicleNumber;
    if (needsReview && driver.currentBookingId) throw new HttpError(409, "Finish your current ride before changing licence or vehicle details.");
    if (needsReview) await assertVehicle(connection, data.vehicleTypeId, data.vehicleNumber, Number(driver.id));
    const backToReview = needsReview && ["approved", "rejected"].includes(driver.approvalStatus);
    await connection.execute(
      `UPDATE taxi_drivers SET full_name = ?, phone = ?, license_number = ?, license_expiry = ?, vehicle_type_id = ?, vehicle_number = ?,
              vehicle_model = ?, vehicle_color = ?
              ${backToReview ? ", approval_status = 'pending', availability = 'offline', review_note = 'Licence or vehicle details changed; waiting for review.'" : ""}
       WHERE id = ?`,
      [data.fullName, data.phone, data.licenseNumber, data.licenseExpiry, data.vehicleTypeId, data.vehicleNumber, data.vehicleModel, data.vehicleColor, driver.id],
    );
    await connection.execute("UPDATE users SET full_name = ?, phone = ? WHERE id = ?", [data.fullName, data.phone, userId]);
  });
  return driverDashboard(userId);
}

const documentSchema = z.object({ documentType: z.enum(DOCUMENT_TYPES, { error: "Choose which document this is." }) });

export async function uploadDriverDocument(userId, input, files = []) {
  const { documentType } = parse(documentSchema, input);
  const driver = await Driver.byUserId(userId);
  if (!driver) throw new HttpError(404, "Complete your driver registration first.");
  const file = (files || []).find((item) => item?.buffer?.length);
  if (!file) throw new HttpError(400, "Choose a file to upload.");
  const [[{ count }]] = await pool.execute("SELECT COUNT(*) AS count FROM driver_documents WHERE driver_id = ?", [driver.id]);
  if (Number(count) >= 30) throw new HttpError(409, "You’ve uploaded the maximum number of documents. Contact support to remove old ones.");
  const saved = await saveUpload(DOCUMENT_AREA, file);
  try {
    await Driver.addDocument(driver.id, { documentType, ...saved });
  } catch (error) {
    await discardUpload(DOCUMENT_AREA, saved.storedName);
    throw error;
  }
  return Driver.documents(driver.id);
}

/** A document file, for its own driver (userId) or for an administrator (userId null). */
export async function driverDocumentFile(documentIdValue, userId = null) {
  const id = routeId(documentIdValue, "Document not found.");
  const document = await Driver.document(id);
  if (!document) throw new HttpError(404, "Document not found.");
  if (userId !== null) {
    const driver = await Driver.byUserId(userId);
    if (!driver || driver.id !== document.driverId) throw new HttpError(404, "Document not found.");
  }
  return { buffer: await readUpload(DOCUMENT_AREA, document.storedName), contentType: document.mimeType, fileName: document.originalName };
}

/* ---------- Availability and location ---------- */

const pointSchema = z.object({ lat: field.latitude, lng: field.longitude });
const lastPing = new Map();

async function writeLocation(connection, driver, { lat, lng }) {
  await connection.execute("UPDATE taxi_drivers SET current_lat = ?, current_lng = ?, location_updated_at = NOW() WHERE id = ?", [lat, lng, driver.id]);
  if (driver.currentBookingId) {
    // The customer only sees the position while the driver is on the way or driving them.
    await connection.execute(
      `UPDATE taxi_bookings SET driver_lat = ?, driver_lng = ?, location_updated_at = NOW()
       WHERE id = ? AND driver_id = ? AND status IN (${DRIVER_ON_RIDE.map(() => "?").join(", ")})`,
      [lat, lng, driver.currentBookingId, driver.id, ...DRIVER_ON_RIDE],
    );
  }
}

export async function setAvailability(userId, input = {}) {
  const availability = input.availability === "online" ? "online" : input.availability === "offline" ? "offline" : null;
  if (!availability) throw new HttpError(400, "Choose online or offline.");
  const driver = await Driver.byUserId(userId);
  if (!driver) throw new HttpError(404, "Complete your driver registration first.");

  if (availability === "online") {
    if (driver.approvalStatus !== "approved" || driver.status !== "active") {
      throw new HttpError(403, "Your driver account must be approved before you can go online.");
    }
    if (driver.licenseExpiry && driver.licenseExpiry <= todayInNepal()) {
      throw new HttpError(409, "Your driving licence has expired. Update it in your profile; Tripzo will review it again.");
    }
    const point = parse(pointSchema, input);
    if (!insideServiceArea(point)) throw new HttpError(422, "You can go online only inside Tripzo’s service area (Nepal).");
    await writeLocation(pool, driver, point);
    await pool.execute("UPDATE taxi_drivers SET availability = 'online' WHERE id = ?", [driver.id]);
    return driverDashboard(userId);
  }

  if (driver.currentBookingId) {
    const [rows] = await pool.execute("SELECT status FROM taxi_bookings WHERE id = ?", [driver.currentBookingId]);
    if (rows[0] && DRIVER_ON_RIDE.includes(rows[0].status)) {
      throw new HttpError(409, "Finish or hand back your current ride before going offline.");
    }
  }
  await pool.execute("UPDATE taxi_drivers SET availability = 'offline' WHERE id = ?", [driver.id]);
  // Going offline passes a waiting ride request on to the next driver.
  await withdrawOfferFrom(driver.id);
  return driverDashboard(userId);
}

/** Location pings from the driver app (only while online), at most one stored every 3 seconds. */
export async function updateDriverLocation(userId, input) {
  const point = parse(pointSchema, input);
  if (!insideServiceArea(point)) throw new HttpError(422, "This location is outside Tripzo’s service area.");
  const now = Date.now();
  if (now - (lastPing.get(userId) || 0) < 3000) return { stored: false };
  lastPing.set(userId, now);
  if (lastPing.size > 5000) lastPing.clear();
  const driver = await Driver.byUserId(userId);
  if (!driver || driver.approvalStatus !== "approved") throw new HttpError(403, "Your driver account isn’t approved.");
  if (driver.availability !== "online") throw new HttpError(409, "Go online to share your location.");
  await writeLocation(pool, driver, point);
  return { stored: true };
}

/* ---------- Administrators ---------- */

export async function adminDriverDetail(idValue) {
  const id = routeId(idValue, "Driver not found.");
  const driver = await Driver.byId(id);
  if (!driver) throw new HttpError(404, "Driver not found.");
  const [documents, stats] = await Promise.all([Driver.documents(id), Driver.stats(id)]);
  return { ...driver, documents, stats };
}

const reviewSchema = z.object({
  decision: z.enum(["approve", "reject", "suspend", "reinstate"], { error: "Choose a decision." }),
  note: field.optionalText("The note", 500),
});

export async function reviewDriver(adminId, idValue, input) {
  const id = routeId(idValue, "Driver not found.");
  const { decision, note } = parse(reviewSchema, input);
  if (["reject", "suspend"].includes(decision) && !note) throw new HttpError(400, "Give the driver a reason.");
  const result = await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      "SELECT id, user_id AS userId, approval_status AS approvalStatus, current_booking_id AS currentBookingId, license_expiry AS licenseExpiry FROM taxi_drivers WHERE id = ? FOR UPDATE",
      [id],
    );
    const driver = rows[0];
    if (!driver) throw new HttpError(404, "Driver not found.");
    const allowed = {
      approve: ["pending", "rejected"],
      reject: ["pending"],
      suspend: ["approved"],
      reinstate: ["suspended"],
    }[decision];
    if (!allowed.includes(driver.approvalStatus)) throw new HttpError(409, `A ${driver.approvalStatus} driver can’t be ${decision === "approve" ? "approved" : `${decision}ed`}.`);

    if (decision === "approve") {
      const [docs] = await connection.execute(
        "SELECT DISTINCT document_type AS type FROM driver_documents WHERE driver_id = ? AND review_status = 'accepted'",
        [id],
      );
      const accepted = new Set(docs.map((doc) => doc.type));
      const missing = REQUIRED_DOCUMENTS.filter((type) => !accepted.has(type));
      if (missing.length) throw new HttpError(409, "Accept the driver’s driving licence and vehicle registration documents before approving.");
      if (!driver.licenseExpiry || String(driver.licenseExpiry) <= todayInNepal()) throw new HttpError(409, "The driver’s licence has expired.");
    }
    if (decision === "suspend" && driver.currentBookingId) {
      const [ride] = await connection.execute("SELECT status FROM taxi_bookings WHERE id = ?", [driver.currentBookingId]);
      if (ride[0] && DRIVER_ON_RIDE.includes(ride[0].status)) {
        throw new HttpError(409, "The driver is on a ride. Cancel it from the dispatch desk first, or suspend after the ride.");
      }
    }
    const status = { approve: "approved", reject: "rejected", suspend: "suspended", reinstate: "approved" }[decision];
    await connection.execute(
      `UPDATE taxi_drivers SET approval_status = ?, review_note = ?, reviewed_by = ?, reviewed_at = NOW()
              ${status === "approved" ? "" : ", availability = 'offline'"} WHERE id = ?`,
      [status, note, adminId, id],
    );
    const messages = {
      approve: ["You’re approved to drive with Tripzo", "Go online from your driver dashboard to start receiving ride requests."],
      reject: ["Driver application not approved", note],
      suspend: ["Your driver account is suspended", note],
      reinstate: ["Your driver account is active again", note || "You can go online again."],
    };
    await Notification.create(connection, { userId: driver.userId, category: "driver_account", title: messages[decision][0], body: messages[decision][1], link: "/driver" });
    return { id, approvalStatus: status, currentBookingId: driver.currentBookingId };
  });
  // A suspended driver must not keep a waiting ride request.
  if (decision === "suspend" && result.currentBookingId) await withdrawOfferFrom(id);
  return adminDriverDetail(id);
}

const adminDriverStatusSchema = z.object({ status: z.enum(["active", "inactive"], { error: "Choose an account status." }) });
const adminDriverVehicleSchema = z.object({ vehicleTypeId: field.id });

/** Admin may disable an approved driver; an active trip must finish first. */
export async function setAdminDriverStatus(idValue, input) {
  const id = routeId(idValue, "Driver not found.");
  const { status } = parse(adminDriverStatusSchema, input);
  const result = await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      "SELECT id, user_id AS userId, approval_status AS approvalStatus, current_booking_id AS currentBookingId FROM taxi_drivers WHERE id = ? FOR UPDATE",
      [id],
    );
    const driver = rows[0];
    if (!driver) throw new HttpError(404, "Driver not found.");
    if (status === "active" && driver.approvalStatus !== "approved") {
      throw new HttpError(409, "Approve the driver application before activating the account.");
    }
    if (status === "inactive" && driver.currentBookingId) {
      const [rides] = await connection.execute("SELECT status FROM taxi_bookings WHERE id = ?", [driver.currentBookingId]);
      if (rides[0] && DRIVER_ON_RIDE.includes(rides[0].status)) throw new HttpError(409, "The driver must finish the current ride before deactivation.");
    }
    await connection.execute(
      "UPDATE taxi_drivers SET status = ?, availability = IF(? = 'inactive', 'offline', availability) WHERE id = ?",
      [status, status, id],
    );
    await Notification.create(connection, {
      userId: driver.userId,
      category: "driver_account",
      title: status === "active" ? "Your driver account is active" : "Your driver account is inactive",
      body: status === "active" ? "You can go online when you are ready." : "Your account is offline. Contact Tripzo if you need help.",
      link: "/driver",
    });
    return { currentBookingId: driver.currentBookingId };
  });
  if (status === "inactive" && result.currentBookingId) await withdrawOfferFrom(id);
  return adminDriverDetail(id);
}

/** Changing the service/vehicle assignment takes the driver offline until an admin reviews it again. */
export async function assignDriverVehicleType(adminId, idValue, input) {
  const id = routeId(idValue, "Driver not found.");
  const { vehicleTypeId } = parse(adminDriverVehicleSchema, input);
  const result = await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      "SELECT id, user_id AS userId, vehicle_type_id AS vehicleTypeId, approval_status AS approvalStatus, current_booking_id AS currentBookingId FROM taxi_drivers WHERE id = ? FOR UPDATE",
      [id],
    );
    const driver = rows[0];
    if (!driver) throw new HttpError(404, "Driver not found.");
    const [types] = await connection.execute("SELECT id, name FROM taxi_vehicle_types WHERE id = ? AND status = 'active'", [vehicleTypeId]);
    if (!types.length) throw new HttpError(400, "Choose an active taxi service.");
    if (Number(driver.vehicleTypeId) === vehicleTypeId) return { currentBookingId: null, changed: false };
    if (driver.currentBookingId) {
      const [rides] = await connection.execute("SELECT status FROM taxi_bookings WHERE id = ?", [driver.currentBookingId]);
      if (rides[0] && DRIVER_ON_RIDE.includes(rides[0].status)) throw new HttpError(409, "The driver must finish the current ride before changing service assignment.");
    }
    await connection.execute(
      `UPDATE taxi_drivers SET vehicle_type_id = ?, availability = 'offline',
       review_note = IF(approval_status = 'approved', 'Taxi service assignment changed; waiting for review.', review_note),
       approval_status = IF(approval_status = 'approved', 'pending', approval_status), reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [vehicleTypeId, adminId, id],
    );
    await Notification.create(connection, {
      userId: driver.userId,
      category: "driver_account",
      title: "Your taxi service assignment changed",
      body: "Your vehicle details are waiting for admin review before you can go online.",
      link: "/driver",
    });
    return { currentBookingId: driver.currentBookingId, changed: true };
  });
  if (result.currentBookingId && result.changed) await withdrawOfferFrom(id);
  return adminDriverDetail(id);
}

const documentReviewSchema = z.object({
  status: z.enum(["accepted", "rejected"], { error: "Accept or reject the document." }),
  note: field.optionalText("The note", 500),
});

export async function reviewDriverDocument(documentIdValue, input) {
  const id = routeId(documentIdValue, "Document not found.");
  const { status, note } = parse(documentReviewSchema, input);
  if (status === "rejected" && !note) throw new HttpError(400, "Tell the driver why the document was rejected.");
  const document = await Driver.document(id);
  if (!document) throw new HttpError(404, "Document not found.");
  await pool.execute("UPDATE driver_documents SET review_status = ?, review_note = ?, reviewed_at = NOW() WHERE id = ?", [status, note, id]);
  if (status === "rejected") {
    const driver = await Driver.byId(document.driverId);
    await Notification.create(pool, {
      userId: driver?.userId,
      category: "driver_account",
      title: "A document needs to be uploaded again",
      body: `${document.originalName}: ${note}`,
      link: "/driver",
    });
  }
  return adminDriverDetail(document.driverId);
}
