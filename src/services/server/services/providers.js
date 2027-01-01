import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import AdminManagement from "../models/AdminManagement.js";
import Catalog from "../models/Catalog.js";
import Notification from "../models/Notification.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import User from "../models/User.js";
import { createSessionToken } from "../utils/adminToken.js";
import { hashPassword } from "../utils/password.js";
import { field, parse, routeId, z } from "../utils/validate.js";
import { cancelByStaff } from "./cancellations.js";
import { runMaintenance } from "./maintenance.js";
import { nepalDateTime } from "../../../lib/format.js";
import { roundMoney } from "../../../lib/pricing.js";

/*
 * Service providers: bus/jeep operators and hotel owners. A provider registers, an administrator approves them,
 * and from then on they manage only their own listings, departures, rooms and bookings. Every query here is
 * scoped by the provider's own id taken from the session, never from the request.
 */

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

const PROVIDER_COLUMNS = `p.id, p.user_id AS userId, p.business_name AS businessName, p.provider_type AS providerType,
  p.contact_phone AS contactPhone, p.contact_email AS contactEmail, p.address, p.registration_number AS registrationNumber,
  p.description, p.approval_status AS approvalStatus, p.review_note AS reviewNote, p.reviewed_at AS reviewedAt, p.created_at AS createdAt`;

const mapProvider = (row) => (row ? { ...row, id: Number(row.id), userId: Number(row.userId) } : null);

async function providerByUser(userId, connection = pool) {
  const [rows] = await connection.execute(`SELECT ${PROVIDER_COLUMNS} FROM service_providers p WHERE p.user_id = ? LIMIT 1`, [userId]);
  return mapProvider(rows[0]);
}

async function approvedProvider(userId, type) {
  const provider = await providerByUser(userId);
  if (!provider) throw new HttpError(404, "Complete your provider registration first.");
  if (provider.approvalStatus !== "approved") throw new HttpError(403, "Your provider account must be approved by Tripzo first.");
  if (type && provider.providerType !== type) {
    throw new HttpError(403, type === "hotel" ? "This is for hotel providers." : "This is for bus and jeep operators.");
  }
  return provider;
}

async function operatorOf(provider) {
  const [rows] = await pool.execute("SELECT id FROM bus_operators WHERE provider_id = ? ORDER BY id LIMIT 1", [provider.id]);
  if (!rows.length) throw new HttpError(409, "Your operator profile isn’t set up yet. Contact Tripzo support.");
  return Number(rows[0].id);
}

/* ---------- Registration and account ---------- */

const registerSchema = z.object({
  fullName: field.fullName,
  email: field.email,
  password: field.password,
  phone: field.phone,
  businessName: field.text("your business name", 2, 180),
  providerType: z.enum(["bus_operator", "hotel"], { error: "Choose bus/jeep operator or hotel." }),
  contactEmail: field.email.optional(),
  address: field.text("your business address", 5, 255),
  registrationNumber: field.optionalText("The registration number", 80),
  description: field.optionalText("The description", 1000),
});

export async function registerProvider(input) {
  const data = parse(registerSchema, input);
  const passwordHash = await hashPassword(data.password);
  try {
    const userId = await inTransaction(async (connection) => {
      const id = await User.create({ fullName: data.fullName, email: data.email, passwordHash, phone: data.phone, role: "provider" }, connection);
      await connection.execute(
        `INSERT INTO service_providers (user_id, business_name, provider_type, contact_phone, contact_email, address, registration_number, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, data.businessName, data.providerType, data.phone, data.contactEmail || data.email, data.address, data.registrationNumber, data.description],
      );
      return id;
    });
    const user = await User.findById(userId);
    return { token: createSessionToken(user), user: { id: Number(user.id), fullName: user.fullName, email: user.email, role: "provider" } };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "An account with this email already exists.");
    throw error;
  }
}

export async function providerAccount(userId) {
  const provider = await providerByUser(userId);
  if (!provider) return { registered: false };
  let operator = null;
  if (provider.providerType === "bus_operator") {
    const [rows] = await pool.execute(
      `SELECT id, name, phone, email, logo_url AS logoUrl, luggage_policy AS luggagePolicy, cancellation_policy AS cancellationPolicy, status
       FROM bus_operators WHERE provider_id = ? ORDER BY id LIMIT 1`,
      [provider.id],
    );
    operator = rows[0] ? { ...rows[0], id: Number(rows[0].id) } : null;
  }
  return { registered: true, provider, operator };
}

const profileSchema = z.object({
  businessName: field.text("your business name", 2, 180),
  contactPhone: field.phone,
  contactEmail: field.email,
  address: field.text("your business address", 5, 255),
  description: field.optionalText("The description", 1000),
});

export async function updateProviderProfile(userId, input) {
  const data = parse(profileSchema, input);
  const provider = await providerByUser(userId);
  if (!provider) throw new HttpError(404, "Complete your provider registration first.");
  await pool.execute(
    "UPDATE service_providers SET business_name = ?, contact_phone = ?, contact_email = ?, address = ?, description = ? WHERE id = ?",
    [data.businessName, data.contactPhone, data.contactEmail, data.address, data.description, provider.id],
  );
  return providerAccount(userId);
}

/* ---------- Bus and jeep operators ---------- */

const operatorScope = (providerId) => ({ condition: "provider_id = ?", params: [providerId] });
const busScope = (providerId) => ({ condition: "operator_id IN (SELECT id FROM bus_operators WHERE provider_id = ?)", params: [providerId] });
const scheduleScope = (providerId) => ({
  condition: "bus_id IN (SELECT b.id FROM buses b JOIN bus_operators o ON o.id = b.operator_id WHERE o.provider_id = ?)",
  params: [providerId],
});

export async function saveOperatorProfile(userId, input = {}) {
  const provider = await approvedProvider(userId, "bus_operator");
  const operatorId = await operatorOf(provider);
  await Catalog.save("bus-operators", { ...input, status: "active" }, operatorId, operatorScope(provider.id));
  return providerAccount(userId);
}

export async function providerBuses(userId) {
  const provider = await approvedProvider(userId, "bus_operator");
  const [rows] = await pool.execute(
    `SELECT b.id, b.bus_number AS busNumber, b.vehicle_category AS vehicleCategory, b.bus_type AS busType, b.seat_rows AS seatRows,
            b.seats_left AS seatsLeft, b.seats_right AS seatsRight, b.back_row_seats AS backRowSeats,
            b.seat_rows * (b.seats_left + b.seats_right) + b.back_row_seats AS totalSeats, b.amenities, b.status
     FROM buses b JOIN bus_operators o ON o.id = b.operator_id WHERE o.provider_id = ? ORDER BY b.bus_number`,
    [provider.id],
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), totalSeats: Number(row.totalSeats) }));
}

export async function saveProviderBus(userId, input = {}, idValue = null) {
  const provider = await approvedProvider(userId, "bus_operator");
  const operatorId = await operatorOf(provider);
  const id = idValue === null ? null : routeId(idValue, "Bus not found.");
  if (id) {
    // A seat layout can't change under bookings already made for upcoming departures.
    const [[{ upcoming }]] = await pool.execute(
      `SELECT COUNT(*) AS upcoming FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id
       WHERE s.bus_id = ? AND s.schedule_status = 'scheduled' AND bk.status IN ('PENDING','CONFIRMED')`,
      [id],
    );
    const [[current]] = await pool.execute(
      "SELECT seat_rows AS seatRows, seats_left AS seatsLeft, seats_right AS seatsRight, back_row_seats AS backRowSeats FROM buses WHERE id = ?",
      [id],
    );
    const layoutChanged = current && ["seatRows", "seatsLeft", "seatsRight", "backRowSeats"].some((key) => input[key] !== undefined && Number(input[key]) !== Number(current[key]));
    if (Number(upcoming) && layoutChanged) throw new HttpError(409, "This bus has bookings on upcoming departures, so its seat layout can’t change.");
  }
  const saved = await Catalog.save("buses", { ...input, operatorId }, id, id ? busScope(provider.id) : null);
  return { id: saved };
}

export async function deactivateProviderBus(userId, idValue) {
  const provider = await approvedProvider(userId, "bus_operator");
  const id = routeId(idValue, "Bus not found.");
  const [[{ upcoming }]] = await pool.execute(
    `SELECT COUNT(*) AS upcoming FROM bus_schedules
     WHERE bus_id = ? AND schedule_status = 'scheduled'
      AND (departure_at > ? OR (DATE(departure_at) <= DATE(?) AND (effective_until IS NULL OR effective_until >= DATE(?))))`,
    [id, nepalDateTime(), nepalDateTime(), nepalDateTime()],
  );
  if (Number(upcoming)) throw new HttpError(409, "Cancel or move this bus’s upcoming departures first.");
  await Catalog.deactivate("buses", id, busScope(provider.id));
  return { id };
}

/** Routes are shared and maintained by Tripzo; operators run departures on them. */
export async function busRoutesForProviders() {
  const [rows] = await pool.execute(
    `SELECT id, origin_city AS originCity, destination_city AS destinationCity, boarding_point AS boardingPoint,
            dropping_point AS droppingPoint, distance_km AS distanceKm
     FROM bus_routes WHERE status = 'active' ORDER BY origin_city, destination_city`,
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), distanceKm: row.distanceKm === null ? null : Number(row.distanceKm) }));
}

export async function providerSchedules(userId) {
  await runMaintenance();
  const provider = await approvedProvider(userId, "bus_operator");
  const [rows] = await pool.execute(
    `SELECT s.id, s.route_id AS routeId, s.bus_id AS busId, CONCAT(r.origin_city, ' → ', r.destination_city) AS route,
            b.bus_number AS busNumber, DATE_FORMAT(s.departure_at, '%Y-%m-%dT%H:%i') AS departureAt,
            DATE_FORMAT(s.arrival_at, '%Y-%m-%dT%H:%i') AS arrivalAt, s.fare, s.currency, s.reserved_seats AS reservedSeats,
            s.operating_days AS operatingDays, DATE_FORMAT(s.effective_until, '%Y-%m-%d') AS effectiveUntil,
            s.schedule_status AS scheduleStatus, b.seat_rows * (b.seats_left + b.seats_right) + b.back_row_seats AS totalSeats,
            (SELECT COALESCE(SUM(bk.seat_count), 0) FROM bus_bookings bk WHERE bk.schedule_id = s.id AND bk.status IN ('CONFIRMED','COMPLETED')) AS seatsSold,
            (SELECT COUNT(*) FROM bus_bookings bk WHERE bk.schedule_id = s.id AND bk.status IN ('PENDING','CONFIRMED')) AS openBookings
     FROM bus_schedules s JOIN bus_routes r ON r.id = s.route_id JOIN buses b ON b.id = s.bus_id
     JOIN bus_operators o ON o.id = b.operator_id
     WHERE o.provider_id = ? ORDER BY s.departure_at DESC LIMIT 500`,
    [provider.id],
  );
  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    fare: Number(row.fare),
    reservedSeats: Array.isArray(row.reservedSeats) ? row.reservedSeats.join(", ") : row.reservedSeats || "",
    totalSeats: Number(row.totalSeats),
    seatsSold: Number(row.seatsSold),
    openBookings: Number(row.openBookings),
  }));
}

export async function saveProviderSchedule(userId, input = {}, idValue = null) {
  const provider = await approvedProvider(userId, "bus_operator");
  const id = idValue === null ? null : routeId(idValue, "Departure not found.");
  const busId = Number(input.busId);
  const [buses] = await pool.execute(
    "SELECT b.id FROM buses b JOIN bus_operators o ON o.id = b.operator_id WHERE b.id = ? AND o.provider_id = ? AND b.status = 'active'",
    [Number.isSafeInteger(busId) ? busId : 0, provider.id],
  );
  if (!buses.length) throw new HttpError(400, "Choose one of your active buses.");
  const [routes] = await pool.execute("SELECT id FROM bus_routes WHERE id = ? AND status = 'active'", [Number(input.routeId) || 0]);
  if (!routes.length) throw new HttpError(400, "Choose an active route.");
  if (input.scheduleStatus === "cancelled") throw new HttpError(400, "Use “Cancel departure” so booked passengers are refunded and told.");
  const departure = String(input.departureAt || "").replace("T", " ");
  if (!id && departure && departure.slice(0, 16) <= nepalDateTime().slice(0, 16)) throw new HttpError(400, "The departure must be in the future.");

  let notify = [];
  let currentSchedule = null;
  if (id) {
    const [current] = await pool.execute(
      `SELECT s.route_id AS routeId, s.bus_id AS busId, DATE_FORMAT(s.departure_at, '%Y-%m-%d %H:%i') AS departureAt,
              s.operating_days AS operatingDays, DATE_FORMAT(s.effective_until, '%Y-%m-%d') AS effectiveUntil, s.schedule_status AS status
       FROM bus_schedules s WHERE s.id = ? AND ${scheduleScope(provider.id).condition}`,
      [id, provider.id],
    );
    if (!current.length) throw new HttpError(404, "Departure not found.");
    currentSchedule = current[0];
    if (current[0].status === "cancelled") throw new HttpError(409, "A cancelled departure can’t be changed. Create a new one.");
    const [booked] = await pool.execute(
      "SELECT DISTINCT user_id AS userId, booking_reference AS reference FROM bus_bookings WHERE schedule_id = ? AND status IN ('PENDING','CONFIRMED')",
      [id],
    );
    if (booked.length && (Number(input.routeId) !== Number(current[0].routeId) || busId !== Number(current[0].busId))) {
      throw new HttpError(409, "Passengers are booked on this departure, so its route and bus can’t change. Cancel it instead.");
    }
    if (booked.length && departure.slice(0, 16) !== current[0].departureAt) notify = booked;
  }
  const saved = await Catalog.save("bus-schedules", {
    ...input,
    ...(currentSchedule ? { operatingDays: input.operatingDays ?? currentSchedule.operatingDays ?? [], effectiveUntil: input.effectiveUntil ?? currentSchedule.effectiveUntil } : {}),
    scheduleStatus: input.scheduleStatus || "scheduled",
  }, id, id ? scheduleScope(provider.id) : null);
  for (const booking of notify) {
    await Notification.create(pool, {
      userId: booking.userId === null ? null : Number(booking.userId),
      category: "booking",
      title: "Your bus departure time changed",
      body: `Booking ${booking.reference} now departs at ${departure.slice(0, 16)}. Contact support if the new time doesn’t work for you.`,
      link: `/buses/booking/${booking.reference}`,
    });
  }
  return { id: saved };
}

/** Cancels a departure: every open booking is cancelled with a full refund request, and passengers are told. */
export async function cancelDeparture(scheduleId, { by, reason, providerId = null }) {
  const why = String(reason || "").trim().slice(0, 255);
  if (why.length < 3) throw new HttpError(400, "Give a reason; passengers will see it.");
  return inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT s.id, s.schedule_status AS status, o.provider_id AS providerId
       FROM bus_schedules s JOIN buses b ON b.id = s.bus_id JOIN bus_operators o ON o.id = b.operator_id WHERE s.id = ? FOR UPDATE`,
      [scheduleId],
    );
    const schedule = rows[0];
    if (!schedule || (providerId !== null && Number(schedule.providerId) !== providerId)) throw new HttpError(404, "Departure not found.");
    if (schedule.status !== "scheduled") throw new HttpError(409, "Only a scheduled departure can be cancelled.");
    const [bookings] = await connection.execute("SELECT id FROM bus_bookings WHERE schedule_id = ? AND status IN ('PENDING','CONFIRMED') ORDER BY id", [scheduleId]);
    let refunds = 0;
    for (const booking of bookings) {
      const result = await cancelByStaff(connection, "bus", Number(booking.id), { by, reason: `Departure cancelled: ${why}`, refund: "full" });
      if (result.refund) refunds += 1;
    }
    await connection.execute("UPDATE bus_schedules SET schedule_status = 'cancelled' WHERE id = ?", [scheduleId]);
    return { id: Number(scheduleId), cancelledBookings: bookings.length, refundRequests: refunds };
  });
}

export async function providerCancelDeparture(userId, idValue, reason) {
  const provider = await approvedProvider(userId, "bus_operator");
  return cancelDeparture(routeId(idValue, "Departure not found."), { by: "provider", reason, providerId: provider.id });
}

export async function providerBusBookings(userId, { scheduleId = "" } = {}) {
  const provider = await approvedProvider(userId, "bus_operator");
  const scheduleFilter = scheduleId ? "AND s.id = ?" : "";
  const [rows] = await pool.execute(
    `SELECT bk.id, bk.booking_reference AS bookingReference, bk.contact_name AS contactName, bk.contact_phone AS contactPhone,
            bk.seat_count AS seats, bk.boarding_point AS boardingPoint, bk.dropping_point AS droppingPoint,
            (SELECT GROUP_CONCAT(CONCAT(p.seat_number, ' ', p.full_name) ORDER BY p.seat_number SEPARATOR ', ') FROM bus_booking_passengers p WHERE p.booking_id = bk.id) AS passengers,
            CONCAT(r.origin_city, ' → ', r.destination_city) AS route, b.bus_number AS busNumber,
            DATE_FORMAT(TIMESTAMP(bk.travel_date, TIME(s.departure_at)), '%Y-%m-%d %H:%i') AS departureAt, bk.total_amount AS totalAmount, bk.currency,
            bk.status, bk.payment_status AS paymentStatus, bk.created_at AS createdAt
     FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id JOIN bus_routes r ON r.id = s.route_id
     JOIN buses b ON b.id = s.bus_id JOIN bus_operators o ON o.id = b.operator_id
     WHERE o.provider_id = ? ${scheduleFilter}
     ORDER BY s.departure_at DESC, bk.id DESC LIMIT 1000`,
    scheduleId ? [provider.id, Number(scheduleId) || 0] : [provider.id],
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), seats: Number(row.seats), totalAmount: Number(row.totalAmount) }));
}

/* ---------- Hotels ---------- */

async function ownHotel(provider, hotelId) {
  const [rows] = await pool.execute("SELECT id FROM hotels WHERE id = ? AND provider_id = ? LIMIT 1", [hotelId, provider.id]);
  if (!rows.length) throw new HttpError(404, "Hotel not found.");
  return hotelId;
}

export async function providerHotels(userId) {
  const provider = await approvedProvider(userId, "hotel");
  const [rows] = await pool.execute("SELECT id FROM hotels WHERE provider_id = ? ORDER BY name", [provider.id]);
  const hotels = [];
  for (const row of rows) {
    const hotel = await AdminManagement.hotel(Number(row.id));
    const [[counts]] = await pool.execute(
      "SELECT COUNT(*) AS rooms, COALESCE(SUM(total_rooms), 0) AS units FROM hotel_rooms WHERE hotel_id = ? AND status = 'active'",
      [row.id],
    );
    hotels.push({ ...hotel, id: Number(hotel.id), roomTypes: Number(counts.rooms), roomUnits: Number(counts.units) });
  }
  return hotels;
}

export async function saveProviderHotel(userId, input = {}, idValue = null) {
  const provider = await approvedProvider(userId, "hotel");
  if (idValue !== null) {
    const id = await ownHotel(provider, routeId(idValue, "Hotel not found."));
    await AdminManagement.saveHotel(input, id);
    await AdminManagement.saveHotelPolicies(id, input);
    return { id };
  }
  const id = await AdminManagement.saveHotel(input);
  await pool.execute("UPDATE hotels SET provider_id = ? WHERE id = ?", [provider.id, id]);
  await AdminManagement.saveHotelPolicies(id, input);
  return { id };
}

export async function deactivateProviderHotel(userId, idValue) {
  const provider = await approvedProvider(userId, "hotel");
  const id = await ownHotel(provider, routeId(idValue, "Hotel not found."));
  await AdminManagement.deleteHotel(id);
  return { id };
}

export async function providerRooms(userId, hotelIdValue) {
  const provider = await approvedProvider(userId, "hotel");
  const hotelId = await ownHotel(provider, routeId(hotelIdValue, "Hotel not found."));
  const rooms = await AdminManagement.rooms(hotelId);
  return rooms.map((room) => ({
    id: Number(room.id),
    roomName: room.room_name,
    roomType: room.room_type,
    description: room.description,
    capacity: Number(room.capacity),
    bedType: room.bed_type,
    pricePerNight: Number(room.price_per_night),
    currency: room.currency,
    totalRooms: Number(room.total_rooms),
    availableRooms: Number(room.available_rooms),
    status: room.status,
  }));
}

export async function saveProviderRoom(userId, hotelIdValue, input = {}, roomIdValue = null) {
  const provider = await approvedProvider(userId, "hotel");
  const hotelId = await ownHotel(provider, routeId(hotelIdValue, "Hotel not found."));
  const roomId = roomIdValue === null ? null : routeId(roomIdValue, "Room not found.");
  const id = await AdminManagement.saveRoom(hotelId, input, roomId);
  return { id };
}

export async function deactivateProviderRoom(userId, hotelIdValue, roomIdValue) {
  const provider = await approvedProvider(userId, "hotel");
  const hotelId = await ownHotel(provider, routeId(hotelIdValue, "Hotel not found."));
  await AdminManagement.deleteRoom(hotelId, routeId(roomIdValue, "Room not found."));
  return { id: Number(roomIdValue) };
}

export async function providerReservations(userId) {
  await runMaintenance();
  const provider = await approvedProvider(userId, "hotel");
  const [rows] = await pool.execute(
    `SELECT r.id, r.booking_reference AS bookingReference, r.guest_name AS guestName, r.guest_phone AS guestPhone, r.guest_email AS guestEmail,
            h.name AS hotelName, room.room_name AS roomName, r.room_count AS rooms, r.check_in AS checkIn, r.check_out AS checkOut,
            r.nights, r.guests, r.total_amount AS totalAmount, r.amount_paid AS amountPaid, r.currency, r.payment_method AS paymentMethod,
            r.payment_status AS paymentStatus, r.status, r.special_requests AS specialRequests, r.created_at AS createdAt
     FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id JOIN hotel_rooms room ON room.id = r.room_id
     WHERE h.provider_id = ? ORDER BY r.check_in DESC, r.id DESC LIMIT 1000`,
    [provider.id],
  );
  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    rooms: Number(row.rooms),
    nights: Number(row.nights),
    guests: Number(row.guests),
    totalAmount: Number(row.totalAmount),
    amountPaid: Number(row.amountPaid),
    balanceDue: roundMoney(Math.max(0, Number(row.totalAmount) - Number(row.amountPaid))),
  }));
}

/** The property records the balance a guest paid at the desk (cash or card at the property). */
export async function recordPropertyPayment(userId, idValue) {
  const provider = await approvedProvider(userId, "hotel");
  const id = routeId(idValue, "Reservation not found.");
  return inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT r.id, r.booking_reference AS reference, r.user_id AS userId, r.status, r.total_amount AS total, r.amount_paid AS paid, r.currency
       FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id WHERE r.id = ? AND h.provider_id = ? FOR UPDATE`,
      [id, provider.id],
    );
    const reservation = rows[0];
    if (!reservation) throw new HttpError(404, "Reservation not found.");
    if (!["CONFIRMED", "COMPLETED"].includes(reservation.status)) throw new HttpError(409, "Only a confirmed stay can have a payment recorded.");
    const balance = roundMoney(Number(reservation.total) - Number(reservation.paid));
    if (!(balance > 0)) throw new HttpError(409, "Nothing is left to pay on this reservation.");
    await connection.execute("UPDATE hotel_reservations SET amount_paid = total_amount, payment_status = 'PAID' WHERE id = ?", [id]);
    const transaction = await PaymentTransaction.recordCompleted(connection, {
      bookingType: "hotel",
      bookingId: id,
      bookingReference: reservation.reference,
      userId: reservation.userId,
      provider: "paid_at_property",
      amount: balance,
      currency: reservation.currency,
      note: `Recorded by provider #${provider.id}`,
    });
    return { id, amountRecorded: balance, transactionReference: transaction };
  });
}

export async function providerCancelReservation(userId, idValue, reason) {
  const provider = await approvedProvider(userId, "hotel");
  const id = routeId(idValue, "Reservation not found.");
  const why = String(reason || "").trim().slice(0, 255);
  if (why.length < 3) throw new HttpError(400, "Give a reason; the guest will see it.");
  return inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      "SELECT r.id FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id WHERE r.id = ? AND h.provider_id = ?",
      [id, provider.id],
    );
    if (!rows.length) throw new HttpError(404, "Reservation not found.");
    // A stay cancelled by the property is refunded in full.
    return cancelByStaff(connection, "hotel", id, { by: "provider", reason: why, refund: "full" });
  });
}

/* ---------- Reports ---------- */

export async function providerReport(userId) {
  await runMaintenance();
  const provider = await approvedProvider(userId);
  const since = `${nepalDateTime(-365 * 24 * 60).slice(0, 7)}-01`;
  let rows;
  if (provider.providerType === "bus_operator") {
    [rows] = await pool.execute(
      `SELECT DATE_FORMAT(bk.travel_date, '%Y-%m') AS month, COUNT(*) AS bookings,
              SUM(bk.status IN ('CONFIRMED','COMPLETED')) AS confirmed, SUM(bk.status = 'CANCELLED') AS cancelled,
              COALESCE(SUM(CASE WHEN bk.status IN ('CONFIRMED','COMPLETED') THEN bk.seat_count END), 0) AS units,
              COALESCE(SUM(CASE WHEN bk.payment_status IN ('PAID','REFUND_PENDING') AND bk.status <> 'CANCELLED' THEN bk.total_amount END), 0) AS revenue,
              MIN(bk.currency) AS currency
       FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id JOIN buses b ON b.id = s.bus_id
       JOIN bus_operators o ON o.id = b.operator_id
       WHERE o.provider_id = ? AND bk.travel_date >= ? GROUP BY month ORDER BY month DESC`,
      [provider.id, since],
    );
  } else {
    [rows] = await pool.execute(
      `SELECT DATE_FORMAT(r.check_in, '%Y-%m') AS month, COUNT(*) AS bookings,
              SUM(r.status IN ('CONFIRMED','COMPLETED')) AS confirmed, SUM(r.status = 'CANCELLED') AS cancelled,
              COALESCE(SUM(CASE WHEN r.status IN ('CONFIRMED','COMPLETED') THEN r.room_count * r.nights END), 0) AS units,
              COALESCE(SUM(CASE WHEN r.status <> 'CANCELLED' THEN r.amount_paid END), 0) AS revenue,
              MIN(r.currency) AS currency
       FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id
       WHERE h.provider_id = ? AND r.check_in >= ? GROUP BY month ORDER BY month DESC`,
      [provider.id, since],
    );
  }
  const months = rows.map((row) => ({
    month: row.month,
    bookings: Number(row.bookings),
    confirmed: Number(row.confirmed),
    cancelled: Number(row.cancelled),
    units: Number(row.units),
    revenue: Number(row.revenue),
    currency: row.currency || "NPR",
  }));
  const [[rating]] = await pool.execute(
    provider.providerType === "bus_operator"
      ? "SELECT ROUND(AVG(sr.rating), 1) AS average, COUNT(*) AS count FROM service_ratings sr JOIN bus_operators o ON o.id = sr.bus_operator_id WHERE o.provider_id = ?"
      : "SELECT ROUND(AVG(sr.rating), 1) AS average, COUNT(*) AS count FROM service_ratings sr JOIN hotels h ON h.id = sr.hotel_id WHERE h.provider_id = ?",
    [provider.id],
  );
  return {
    providerType: provider.providerType,
    unitLabel: provider.providerType === "bus_operator" ? "Seats sold" : "Room nights",
    months,
    rating: rating.average === null ? null : Number(rating.average),
    ratingCount: Number(rating.count),
  };
}

/* ---------- Administrators ---------- */

export async function adminProviders() {
  const [rows] = await pool.execute(
    `SELECT ${PROVIDER_COLUMNS}, u.full_name AS ownerName, u.email AS ownerEmail, u.account_status AS accountStatus,
            (SELECT COUNT(*) FROM hotels h WHERE h.provider_id = p.id) AS hotels,
            (SELECT COUNT(*) FROM buses b JOIN bus_operators o ON o.id = b.operator_id WHERE o.provider_id = p.id) AS buses
     FROM service_providers p JOIN users u ON u.id = p.user_id
     ORDER BY p.approval_status = 'pending' DESC, p.created_at DESC LIMIT 1000`,
  );
  return rows.map((row) => ({ ...mapProvider(row), hotels: Number(row.hotels), buses: Number(row.buses) }));
}

const reviewSchema = z.object({
  decision: z.enum(["approve", "reject", "suspend", "reinstate"], { error: "Choose a decision." }),
  note: field.optionalText("The note", 500),
});

export async function reviewProvider(adminId, idValue, input) {
  const id = routeId(idValue, "Provider not found.");
  const { decision, note } = parse(reviewSchema, input);
  if (["reject", "suspend"].includes(decision) && !note) throw new HttpError(400, "Give the provider a reason.");
  await inTransaction(async (connection) => {
    const [rows] = await connection.execute(`SELECT ${PROVIDER_COLUMNS} FROM service_providers p WHERE p.id = ? FOR UPDATE`, [id]);
    const provider = mapProvider(rows[0]);
    if (!provider) throw new HttpError(404, "Provider not found.");
    const allowed = { approve: ["pending", "rejected"], reject: ["pending"], suspend: ["approved"], reinstate: ["suspended"] }[decision];
    if (!allowed.includes(provider.approvalStatus)) throw new HttpError(409, `This provider is ${provider.approvalStatus}.`);
    const status = { approve: "approved", reject: "rejected", suspend: "suspended", reinstate: "approved" }[decision];
    await connection.execute("UPDATE service_providers SET approval_status = ?, review_note = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [
      status,
      note,
      adminId,
      id,
    ]);
    if (provider.providerType === "bus_operator") {
      const [operators] = await connection.execute("SELECT id FROM bus_operators WHERE provider_id = ?", [id]);
      if (status === "approved" && !operators.length) {
        await connection.execute("INSERT INTO bus_operators (name, phone, email, status, provider_id) VALUES (?, ?, ?, 'active', ?)", [
          provider.businessName,
          provider.contactPhone,
          provider.contactEmail,
          id,
        ]);
      } else if (operators.length) {
        await connection.execute("UPDATE bus_operators SET status = ? WHERE provider_id = ?", [status === "approved" ? "active" : "inactive", id]);
      }
    } else if (status === "suspended") {
      // A suspended hotel provider's properties leave search; the provider re-activates them after reinstatement.
      await connection.execute("UPDATE hotels SET status = 'inactive' WHERE provider_id = ?", [id]);
    }
    const messages = {
      approve: ["Your provider account is approved", provider.providerType === "bus_operator" ? "Add your buses and departures from the provider portal." : "Add your hotels and rooms from the provider portal."],
      reject: ["Provider application not approved", note],
      suspend: ["Your provider account is suspended", note],
      reinstate: ["Your provider account is active again", provider.providerType === "hotel" ? "Re-activate your hotels in the provider portal to show them in search." : note || "Your departures are bookable again."],
    };
    await Notification.create(connection, { userId: provider.userId, category: "provider_account", title: messages[decision][0], body: messages[decision][1], link: "/provider" });
  });
  return (await adminProviders()).find((provider) => provider.id === id);
}

/** Hands an existing hotel or bus operator (e.g. one added by Tripzo before the provider signed up) to an approved provider. */
export async function linkListing(idValue, input = {}) {
  const id = routeId(idValue, "Provider not found.");
  const listingId = routeId(input.listingId, "Listing not found.");
  const [rows] = await pool.execute("SELECT provider_type AS type, approval_status AS status FROM service_providers WHERE id = ?", [id]);
  if (!rows.length) throw new HttpError(404, "Provider not found.");
  if (rows[0].status !== "approved") throw new HttpError(409, "Approve the provider first.");
  const table = rows[0].type === "hotel" ? "hotels" : "bus_operators";
  if (rows[0].type === "bus_operator") {
    const [existing] = await pool.execute("SELECT id FROM bus_operators WHERE provider_id = ? AND id <> ?", [id, listingId]);
    if (existing.length) throw new HttpError(409, "This provider already has an operator profile.");
  }
  const [result] = await pool.execute(`UPDATE ${table} SET provider_id = ? WHERE id = ? AND (provider_id IS NULL OR provider_id = ?)`, [id, listingId, id]);
  if (!result.affectedRows) throw new HttpError(409, "That listing doesn’t exist or already belongs to another provider.");
  return { id, listingId };
}
