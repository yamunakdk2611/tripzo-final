import pool from "../db.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import HttpError from "../utils/HttpError.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { createSessionToken } from "../utils/adminToken.js";
import { assertLoginAllowed, clearLoginFailures, recordLoginFailure } from "../utils/loginLimiter.js";
import { field, parse, z } from "../utils/validate.js";
import { cancelForCustomer, cancellationPreview } from "../services/cancellations.js";
import { runMaintenance } from "../services/maintenance.js";
import { rateBooking, ratingsForUser } from "../services/ratings.js";
import { refundsForUser } from "../services/refunds.js";
import { attachmentFile, closeTicketAsUser, createTicket, listTicketsForUser, replyAsUser, ticketForUser } from "../services/support.js";

/*
 * Accounts shared by customers, drivers and providers: sign-in, profile, password, notifications and support.
 * Customer-only pieces: booking history, payments and receipts, refunds, cancellations and ratings.
 */

const send = (handler, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: (await handler(req)) ?? null });
  } catch (error) {
    next(error);
  }
};

const HOME = { customer: "/account", driver: "/driver", provider: "/provider" };

function publicUser(user) {
  return { id: Number(user.id), fullName: user.fullName, email: user.email, phone: user.phone || null, role: user.role, home: HOME[user.role] || "/" };
}

const registerSchema = z.object({ fullName: field.fullName, email: field.email, password: field.password, phone: field.optionalPhone });

export async function registerCustomer(req, res, next) {
  try {
    const data = parse(registerSchema, req.body);
    const passwordHash = await hashPassword(data.password);
    const id = await User.createCustomer({ fullName: data.fullName, email: data.email, passwordHash, phone: data.phone });
    const user = await User.findById(id);
    return res.status(201).json({ success: true, token: createSessionToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return next(new HttpError(409, "An account with this email already exists."));
    return next(error);
  }
}

/** One sign-in for customers, drivers and providers; the role comes from the database. Admins use /admin/login. */
export async function loginCustomer(req, res, next) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 200) throw new HttpError(400, "Enter a valid email and password.");
    const key = `account:${req.ip}:${email}`;
    assertLoginAllowed(key);
    const user = await User.findByEmail(email);
    const valid = await verifyPassword(password, user?.passwordHash);
    if (!user || !HOME[user.role] || user.accountStatus !== "active" || !valid) {
      recordLoginFailure(key);
      throw new HttpError(401, "Email or password is incorrect.");
    }
    clearLoginFailures(key);
    return res.json({ success: true, token: createSessionToken(user), user: publicUser(user) });
  } catch (error) {
    next(error);
  }
}

/** Signed-out visitors get `data: null` rather than a 401, since every page asks. */
export const customerProfile = send(async (req) => {
  if (!req.user) return null;
  const [[{ unread }]] = await pool.execute("SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND read_at IS NULL", [req.user.id]);
  return { ...publicUser(req.user), unreadNotifications: Number(unread) };
});

const profileSchema = z.object({ fullName: field.fullName, phone: field.optionalPhone });

export const updateProfile = send(async (req) => {
  if (req.user.role === "driver") throw new HttpError(400, "Drivers update their details from the driver dashboard.");
  const data = parse(profileSchema, req.body);
  return publicUser(await User.updateProfile(req.user.id, data));
});

const passwordSchema = z.object({ currentPassword: z.string({ error: "Enter your current password." }).min(1, "Enter your current password.").max(200), newPassword: field.password });

export const changePassword = send(async (req) => {
  const data = parse(passwordSchema, req.body);
  const key = `password:${req.user.id}`;
  assertLoginAllowed(key);
  if (!(await verifyPassword(data.currentPassword, await User.passwordHash(req.user.id)))) {
    recordLoginFailure(key);
    throw new HttpError(400, "Your current password is incorrect.");
  }
  clearLoginFailures(key);
  if (data.currentPassword === data.newPassword) throw new HttpError(400, "Choose a password different from your current one.");
  await User.setPassword(req.user.id, await hashPassword(data.newPassword));
  return { changed: true };
});

/* ---------- Notifications ---------- */

export const notifications = send((req) => Notification.list(req.user.id, 40));

export const markNotificationsRead = send(async (req) => {
  const ids = req.body?.ids === "all" ? "all" : Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isSafeInteger).slice(0, 100) : [];
  await Notification.markRead(req.user.id, ids);
  return Notification.list(req.user.id, 40);
});

/* ---------- Bookings, payments and refunds (customers) ---------- */

const PAYMENT_LABEL = "CASE dp.payment_status WHEN 'SUCCESS' THEN 'PAID' WHEN 'REFUND_PENDING' THEN 'REFUND_PENDING' WHEN 'REFUNDED' THEN 'REFUNDED' WHEN 'FAILED' THEN 'FAILED' ELSE 'PENDING' END";

/** Every booking made while signed in, across services, newest travel date first. */
export const customerTravelBookings = send(async (req) => {
  await runMaintenance();
  const id = req.customer.id;
  const [[flights], [hotels], [taxis], [buses], ratings] = await Promise.all([
    pool.execute(
      `SELECT b.booking_reference AS bookingReference, 'flight' AS bookingType,
              CONCAT(dep.iata_code, ' → ', arr.iata_code, IF(b.trip_type = 'round_trip', ' (return)', '')) AS title,
              CONCAT(al.airline_name, ' ', fs.flight_number) AS subtitle, b.travel_date AS startDate, b.return_date AS endDate,
              (SELECT COUNT(*) FROM passengers p WHERE p.booking_id = b.id) AS travellers, b.total_amount AS amount, b.currency,
              ${PAYMENT_LABEL} AS paymentStatus,
              CASE b.booking_status WHEN 'PENDING_PAYMENT' THEN 'PENDING' ELSE b.booking_status END AS status, b.created_at AS createdAt
       FROM bookings b
       JOIN flight_schedules fs ON fs.id = b.flight_schedule_id
       JOIN airlines al ON al.id = fs.airline_id
       JOIN airports dep ON dep.id = fs.departure_airport_id
       JOIN airports arr ON arr.id = fs.arrival_airport_id
       LEFT JOIN demo_payments dp ON dp.booking_id = b.id
       WHERE b.user_id = ?`,
      [id],
    ),
    pool.execute(
      `SELECT r.booking_reference AS bookingReference, 'hotel' AS bookingType, h.name AS title, room.room_name AS subtitle,
              r.check_in AS startDate, r.check_out AS endDate, r.guests AS travellers, r.total_amount AS amount, r.currency,
              r.payment_status AS paymentStatus, r.status, r.created_at AS createdAt
       FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id JOIN hotel_rooms room ON room.id = r.room_id
       WHERE r.user_id = ?`,
      [id],
    ),
    pool.execute(
      `SELECT t.booking_reference AS bookingReference, 'taxi' AS bookingType, CONCAT(t.pickup_location, ' → ', t.destination) AS title,
              COALESCE(t.vehicle_type_name, r.vehicle_type, 'Taxi') AS subtitle, t.pickup_date AS startDate,
              TIME_FORMAT(t.pickup_time, '%H:%i') AS endDate, t.passengers AS travellers, t.fare AS amount, t.currency,
              t.payment_status AS paymentStatus, t.status, t.created_at AS createdAt
       FROM taxi_bookings t LEFT JOIN taxi_routes r ON r.id = t.route_id WHERE t.user_id = ?`,
      [id],
    ),
    pool.execute(
      `SELECT bk.booking_reference AS bookingReference, 'bus' AS bookingType, CONCAT(rt.origin_city, ' → ', rt.destination_city) AS title,
              CONCAT(o.name, ' · ', b.bus_type) AS subtitle, DATE(s.departure_at) AS startDate,
              DATE_FORMAT(s.departure_at, '%H:%i') AS endDate, bk.seat_count AS travellers, bk.total_amount AS amount, bk.currency,
              bk.payment_status AS paymentStatus, bk.status, bk.created_at AS createdAt
       FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id JOIN bus_routes rt ON rt.id = s.route_id
       JOIN buses b ON b.id = s.bus_id JOIN bus_operators o ON o.id = b.operator_id
       WHERE bk.user_id = ?`,
      [id],
    ),
    ratingsForUser(id),
  ]);
  const rated = new Map(ratings.map((rating) => [rating.bookingReference, rating.rating]));
  const all = [...flights, ...hotels, ...taxis, ...buses].map((booking) => ({
    ...booking,
    amount: Number(booking.amount),
    travellers: Number(booking.travellers),
    rating: rated.get(booking.bookingReference) ?? null,
    canRate: booking.status === "COMPLETED" && !rated.has(booking.bookingReference),
  }));
  all.sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  return all;
});

export const customerPayments = send(async (req) => {
  const [transactions, refunds] = await Promise.all([PaymentTransaction.listForUser(req.customer.id), refundsForUser(req.customer.id)]);
  return { transactions, refunds };
});

export const customerReceipt = send((req) => PaymentTransaction.receipt(String(req.params.reference || "").toUpperCase(), req.customer.id));

export const rate = send((req) => rateBooking(req.customer.id, req.body), 201);

export const previewCancellation = send((req) => cancellationPreview(req.params.service, req.params.reference, req.customer.id));

export const cancelBooking = send((req) =>
  cancelForCustomer(req.params.service, req.params.reference, req.customer.id, { reason: req.body?.reason, expectedRefund: req.body?.expectedRefund }),
);

/* ---------- Support (customers, drivers and providers) ---------- */

export const tickets = send((req) => listTicketsForUser(req.user.id));
export const ticket = send((req) => ticketForUser(req.user.id, req.params.reference));
export const openTicket = send((req) => createTicket(req.user, req.body, req.files), 201);
export const replyToTicket = send((req) => replyAsUser(req.user, req.params.reference, req.body, req.files));
export const closeTicket = send((req) => closeTicketAsUser(req.user, req.params.reference));

export async function ticketAttachment(req, res, next) {
  try {
    res.sendFile(await attachmentFile(req.params.id, req.user.id));
  } catch (error) {
    next(error);
  }
}

