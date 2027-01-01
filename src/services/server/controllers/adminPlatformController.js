import pool from "../db.js";
import AdminManagement, { intId } from "../models/AdminManagement.js";
import Booking from "../models/Booking.js";
import BusBooking from "../models/BusBooking.js";
import Catalog from "../models/Catalog.js";
import HotelReservation from "../models/HotelReservation.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import Settings from "../models/Settings.js";
import TaxiBooking from "../models/TaxiBooking.js";
import HttpError from "../utils/HttpError.js";
import { cancelDeparture } from "../services/providers.js";

const respond = (handler, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: (await handler(req)) ?? null });
  } catch (error) {
    next(error);
  }
};

const recordId = (value) => {
  const id = intId(value);
  if (!id) throw new HttpError(400, "Invalid record ID.");
  return id;
};

const audit = (req, action, entity, id, description) => AdminManagement.audit(req.admin.id, req, action, entity, id, description);

/* ---------- Inventory catalogue (extras, vehicles, drivers, buses) ---------- */

export const catalogList = respond((req) => Catalog.list(req.params.entity));

export const catalogCreate = respond(async (req) => {
  const id = await Catalog.save(req.params.entity, req.body);
  await audit(req, "create", req.params.entity, id, `${Catalog.label(req.params.entity)} created`);
  return { id };
}, 201);

export const catalogUpdate = respond(async (req) => {
  const id = recordId(req.params.id);
  if (req.params.entity === "bus-schedules" && req.body?.scheduleStatus === "cancelled") {
    const [rows] = await pool.execute("SELECT schedule_status AS status FROM bus_schedules WHERE id = ?", [id]);
    if (rows[0] && rows[0].status !== "cancelled") throw new HttpError(400, "Use “Cancel departure” so booked passengers are refunded and told.");
  }
  await Catalog.save(req.params.entity, req.body, id);
  await audit(req, "update", req.params.entity, id, `${Catalog.label(req.params.entity)} updated`);
  return { id };
});

export const catalogDeactivate = respond(async (req) => {
  const id = recordId(req.params.id);
  if (req.params.entity === "bus-schedules") {
    // Cancelling a departure cancels its bookings and opens full refund requests for paid ones.
    const result = await cancelDeparture(id, { by: "admin", reason: String(req.body?.reason || "Departure cancelled by Tripzo") });
    await audit(req, "cancel", "bus-schedules", id, `Departure cancelled; ${result.cancelledBookings} booking(s) cancelled`);
    return result;
  }
  const status = await Catalog.deactivate(req.params.entity, id);
  await audit(req, status === "deleted" ? "delete" : "deactivate", req.params.entity, id, `${Catalog.label(req.params.entity)} ${status}`);
  return { id, status };
});

/* ---------- Fees ---------- */

export const pricing = respond(() => Settings.pricing());

export const savePricing = respond(async (req) => {
  const saved = await Settings.savePricing(req.body);
  await audit(req, "update", "pricing", null, "Taxes, service fees and discounts updated");
  return saved;
});

/* ---------- Booking status changes ---------- */

/*
 * Admins confirm or complete bookings and record cash taken at a counter. Cancelling (with its refund policy)
 * and refunds have their own endpoints, so they always open a refund request and a ledger entry.
 */
const BOOKING_FLOW = { PENDING: ["CONFIRMED"], CONFIRMED: ["COMPLETED"], CANCELLED: [], COMPLETED: [] };

function nextStatus(flow, current, requested) {
  const status = String(requested || current);
  if (status === "CANCELLED" && status !== current) throw new HttpError(400, "Use “Cancel booking” so the cancellation policy and refund are applied.");
  if (status !== current && !(flow[current] || []).includes(status)) {
    throw new HttpError(409, `A ${current.toLowerCase().replace(/_/g, " ")} booking can’t move to ${status.toLowerCase().replace(/_/g, " ")}.`);
  }
  return status;
}

function nextPaymentStatus(current, requested) {
  const status = String(requested || current);
  if (status === current) return status;
  if (status === "REFUNDED" || status === "REFUND_PENDING") throw new HttpError(400, "Refunds go through the Refunds page.");
  if (status !== "PAID") throw new HttpError(400, "You can only record a payment as received.");
  if (!["PENDING", "PARTIALLY_PAID", "FAILED"].includes(current)) throw new HttpError(409, "This booking’s payment can’t be changed here.");
  return status;
}

async function lockRow(connection, table, id, columns) {
  const [rows] = await connection.execute(`SELECT ${columns} FROM ${table} WHERE id = ? FOR UPDATE`, [id]);
  if (!rows.length) throw new HttpError(404, "Booking not found.");
  return rows[0];
}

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

/** Cash or card taken at a Tripzo or partner counter, recorded in the payment ledger. */
async function recordCounterPayment(connection, bookingType, row, amount) {
  if (!(amount > 0)) return;
  await PaymentTransaction.recordCompleted(connection, {
    bookingType,
    bookingId: row.id,
    bookingReference: row.reference,
    userId: row.userId,
    provider: "counter",
    amount,
    currency: row.currency,
    note: "Recorded by an administrator",
  });
}

export const updateHotelReservation = respond(async (req) => {
  const id = recordId(req.params.id);
  const result = await inTransaction(async (connection) => {
    const row = await lockRow(
      connection,
      "hotel_reservations",
      id,
      "id, booking_reference AS reference, user_id AS userId, currency, status, payment_status AS paymentStatus, total_amount AS total, amount_paid AS paid",
    );
    const status = nextStatus(BOOKING_FLOW, row.status, req.body?.status);
    const paymentStatus = nextPaymentStatus(row.paymentStatus, req.body?.paymentStatus);
    const paid = paymentStatus === "PAID" ? Number(row.total) : Number(row.paid);
    // An unpaid hold lasts 30 minutes; after that the room may already belong to someone else.
    if (row.status === "PENDING" && status === "CONFIRMED") await HotelReservation.assertRoomsStillHeld(connection, id);
    if (paymentStatus !== row.paymentStatus) await recordCounterPayment(connection, "hotel", row, Math.round((Number(row.total) - Number(row.paid)) * 100) / 100);
    await connection.execute("UPDATE hotel_reservations SET status = ?, payment_status = ?, amount_paid = ? WHERE id = ?", [status, paymentStatus, paid, id]);
    return { id, status, paymentStatus };
  });
  await audit(req, "status_change", "hotel_reservation", id, `Hotel reservation set to ${result.status} / ${result.paymentStatus}`);
  return result;
});

export const busBookings = respond(async () => {
  const [rows] = await pool.execute(
    `SELECT bk.id, bk.booking_reference AS bookingReference, bk.contact_name AS contactName, bk.contact_phone AS contactPhone,
            bk.contact_email AS contactEmail, bk.seat_count AS seats,
            (SELECT GROUP_CONCAT(p.seat_number ORDER BY p.id SEPARATOR ', ') FROM bus_booking_passengers p WHERE p.booking_id = bk.id) AS seatNumbers,
            (SELECT GROUP_CONCAT(CONCAT(p.full_name, ' (', p.seat_number, ')') ORDER BY p.id SEPARATOR ', ')
             FROM bus_booking_passengers p WHERE p.booking_id = bk.id) AS passengers,
            CONCAT(r.origin_city, ' → ', r.destination_city) AS route, CONCAT(o.name, ' · ', b.bus_number) AS bus,
            DATE_FORMAT(TIMESTAMP(bk.travel_date, TIME(s.departure_at)), '%Y-%m-%d %H:%i') AS departureAt,
            DATE_FORMAT(bk.travel_date, '%Y-%m-%d') AS departureDate,
            bk.total_amount AS totalAmount, bk.currency,
            bk.status, bk.payment_status AS paymentStatus, bk.created_at AS createdAt
     FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id JOIN bus_routes r ON r.id = s.route_id
     JOIN buses b ON b.id = s.bus_id JOIN bus_operators o ON o.id = b.operator_id
     ORDER BY bk.created_at DESC LIMIT 500`,
  );
  return rows.map((row) => ({ ...row, totalAmount: Number(row.totalAmount), seats: Number(row.seats) }));
});

export const updateBusBooking = respond(async (req) => {
  const id = recordId(req.params.id);
  const result = await inTransaction(async (connection) => {
    const row = await lockRow(connection, "bus_bookings", id, "id, booking_reference AS reference, user_id AS userId, currency, total_amount AS total, status, payment_status AS paymentStatus");
    const status = nextStatus(BOOKING_FLOW, row.status, req.body?.status);
    const paymentStatus = nextPaymentStatus(row.paymentStatus, req.body?.paymentStatus);
    if (row.status === "PENDING" && status === "CONFIRMED") await BusBooking.assertSeatsStillHeld(connection, id);
    if (paymentStatus !== row.paymentStatus) await recordCounterPayment(connection, "bus", row, Number(row.total));
    await connection.execute("UPDATE bus_bookings SET status = ?, payment_status = ? WHERE id = ?", [status, paymentStatus, id]);
    return { id, status, paymentStatus };
  });
  await audit(req, "status_change", "bus_booking", id, `Bus booking set to ${result.status} / ${result.paymentStatus}`);
  return result;
});

/* ---------- All bookings ---------- */

/** One list across services, with statuses normalised to the shared vocabulary. */
export const allBookings = respond(async () => {
  const [rows] = await pool.query(
    `SELECT * FROM (
       SELECT 'flight' AS service, b.id, b.booking_reference AS reference,
              COALESCE((SELECT CONCAT(p.first_name, ' ', p.last_name) FROM passengers p WHERE p.booking_id = b.id ORDER BY p.id LIMIT 1), '—') AS customer,
              CONCAT(fs.flight_number, ' · ', dep.iata_code, ' → ', arr.iata_code) AS summary, b.travel_date AS serviceDate,
              CASE b.booking_status WHEN 'PENDING_PAYMENT' THEN 'PENDING' ELSE b.booking_status END AS status,
              CASE dp.payment_status WHEN 'SUCCESS' THEN 'PAID' WHEN 'FAILED' THEN 'FAILED' WHEN 'REFUND_PENDING' THEN 'REFUND_PENDING'
                   WHEN 'REFUNDED' THEN 'REFUNDED' ELSE 'PENDING' END AS paymentStatus,
              b.total_amount AS amount, b.currency, b.created_at AS createdAt
       FROM bookings b
       LEFT JOIN flight_schedules fs ON fs.id = b.flight_schedule_id
       LEFT JOIN airports dep ON dep.id = fs.departure_airport_id
       LEFT JOIN airports arr ON arr.id = fs.arrival_airport_id
       LEFT JOIN demo_payments dp ON dp.booking_id = b.id
       UNION ALL
       SELECT 'hotel', r.id, r.booking_reference, r.guest_name, CONCAT(h.name, ' · ', r.nights, ' night(s)'), r.check_in,
              r.status, r.payment_status, r.total_amount, r.currency, r.created_at
       FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id
       UNION ALL
       SELECT 'taxi', t.id, t.booking_reference, t.customer_name, CONCAT(t.pickup_location, ' → ', t.destination), t.pickup_date,
              t.status, t.payment_status, t.fare, t.currency, t.created_at
       FROM taxi_bookings t
       UNION ALL
       SELECT 'bus', bk.id, bk.booking_reference, bk.contact_name, CONCAT(r.origin_city, ' → ', r.destination_city),
              bk.travel_date, bk.status, bk.payment_status, bk.total_amount, bk.currency, bk.created_at
       FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id JOIN bus_routes r ON r.id = s.route_id
     ) AS everything
     ORDER BY createdAt DESC
     LIMIT 1000`,
  );
  return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
});

const LOADERS = {
  flight: (reference) => Booking.getByReference(reference),
  hotel: (reference) => HotelReservation.getByReference(reference),
  taxi: (reference) => TaxiBooking.getByReference(reference),
  bus: (reference) => BusBooking.getByReference(reference),
};

export const bookingDetail = respond(async (req) => {
  const load = LOADERS[req.params.service];
  const reference = String(req.params.reference || "").trim().toUpperCase();
  if (!load || !/^[A-Z]{2,4}-[A-Z0-9-]{10,40}$/.test(reference)) throw new HttpError(400, "Invalid booking.");
  const booking = await load(reference);
  if (!booking) throw new HttpError(404, "Booking not found.");
  return { service: req.params.service, booking };
});
