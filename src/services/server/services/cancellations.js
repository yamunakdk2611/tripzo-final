import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Notification from "../models/Notification.js";
import Settings from "../models/Settings.js";
import { BOOKING_LINKS, BOOKING_PATTERNS } from "./bookingLinks.js";
import { cancelPendingPayments, openRefundRequest } from "./refunds.js";
import { nepalDateTime } from "../../../lib/format.js";
import { roundMoney } from "../../../lib/pricing.js";

/*
 * Cancellation policies for flights, hotels and buses (taxi rides are cancelled by the dispatch service).
 * The same function decides what a customer sees before cancelling and what happens when they confirm, so the
 * preview can never promise a different refund from the one opened. A refund is always a pending request that
 * an administrator approves; refunds are simulated and no money moves.
 *
 *   Flight  cancellable until departure; paid fares are refunded in full only when every fare on the booking is
 *           refundable (set per fare by the admin), otherwise nothing is refunded.
 *   Hotel   cancellable until check-in; the amount paid is refunded in full when cancelled at least the hotel's
 *           free-cancellation hours before check-in, otherwise nothing is refunded.
 *   Bus     cancellable until departure; the admin-set percentage is refunded when cancelled at least the
 *           admin-set number of hours before departure, otherwise nothing is refunded.
 */

const SERVICES = ["flight", "hotel", "bus"];
const TABLES = { flight: "bookings", hotel: "hotel_reservations", bus: "bus_bookings" };
const STATUS_COLUMN = { flight: "booking_status", hotel: "status", bus: "status" };
const OPEN_STATUSES = { flight: ["PENDING_PAYMENT", "CONFIRMED"], hotel: ["PENDING", "CONFIRMED"], bus: ["PENDING", "CONFIRMED"] };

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

const hoursBetween = (from, to) => (new Date(`${to.replace(" ", "T")}Z`) - new Date(`${from.replace(" ", "T")}Z`)) / 3600000;
const money = (currency, amount) => `${currency} ${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Loads what the policy needs. The booking row is locked when a connection inside a transaction is given. */
async function loadBooking(connection, service, where, value, { lock }) {
  const table = TABLES[service];
  const [base] = await connection.execute(
    `SELECT id FROM ${table} WHERE ${where === "id" ? "id" : "booking_reference"} = ? LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [value],
  );
  if (!base.length) return null;
  const id = Number(base[0].id);

  if (service === "flight") {
    const [[row]] = await connection.execute(
      `SELECT b.id, b.booking_reference AS reference, b.user_id AS userId, b.booking_status AS status, b.total_amount AS total, b.currency,
              CONCAT(b.travel_date, ' ', COALESCE(DATE_FORMAT(fs.departure_at, '%H:%i:%s'), '00:00:00')) AS startsAt,
              f.refundable AS outboundRefundable, b.return_fare_id AS returnFareId, rf.refundable AS returnRefundable,
              dp.payment_status AS paymentStatus, dp.amount AS paidAmount
       FROM bookings b
       LEFT JOIN flight_schedules fs ON fs.id = b.flight_schedule_id
       LEFT JOIN fares f ON f.id = b.fare_id
       LEFT JOIN fares rf ON rf.id = b.return_fare_id
       LEFT JOIN demo_payments dp ON dp.booking_id = b.id
       WHERE b.id = ?`,
      [id],
    );
    const refundable = Number(row.outboundRefundable) === 1 && (!row.returnFareId || Number(row.returnRefundable) === 1);
    return {
      ...row,
      paid: ["SUCCESS", "REFUND_PENDING", "REFUNDED"].includes(row.paymentStatus),
      paidAmount: row.paidAmount === null ? Number(row.total) : Number(row.paidAmount),
      refundRule: refundable ? { percent: 100 } : { percent: 0 },
      policyNote: refundable
        ? "Refundable fare: the full amount paid is refunded once Tripzo approves the refund."
        : "Non-refundable fare: cancelling releases the seats, but the amount paid isn’t refunded.",
    };
  }

  if (service === "hotel") {
    const [[row]] = await connection.execute(
      `SELECT r.id, r.booking_reference AS reference, r.user_id AS userId, r.status, r.total_amount AS total, r.currency,
              r.amount_paid AS paidAmount, r.payment_status AS paymentStatus,
              CONCAT(r.check_in, ' ', COALESCE(TIME_FORMAT(h.check_in_time, '%H:%i:%s'), '14:00:00')) AS startsAt,
              h.free_cancellation_hours AS freeHours, h.name AS hotelName, h.provider_id AS providerId
       FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id WHERE r.id = ?`,
      [id],
    );
    const freeHours = row.freeHours === null ? null : Number(row.freeHours);
    return {
      ...row,
      paid: Number(row.paidAmount) > 0,
      paidAmount: Number(row.paidAmount),
      refundRule: freeHours === null ? { percent: 0 } : { percent: 100, minHours: freeHours },
      policyNote:
        freeHours === null
          ? "This property doesn’t offer free cancellation, so the amount paid isn’t refunded."
          : `Free cancellation until ${freeHours} hours before check-in; after that the amount paid isn’t refunded.`,
    };
  }

  const ops = await Settings.operations(connection);
  const [[row]] = await connection.execute(
    `SELECT bk.id, bk.booking_reference AS reference, bk.user_id AS userId, bk.status, bk.total_amount AS total, bk.currency,
            bk.payment_status AS paymentStatus,
            DATE_FORMAT(TIMESTAMP(bk.travel_date, TIME(s.departure_at)), '%Y-%m-%d %H:%i:%s') AS startsAt,
            o.name AS operatorName, o.provider_id AS providerId
     FROM bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id JOIN buses b ON b.id = s.bus_id
     JOIN bus_operators o ON o.id = b.operator_id WHERE bk.id = ?`,
    [id],
  );
  const percent = ops["cancellation.busRefundPercent"];
  const cutoff = ops["cancellation.busCutoffHours"];
  return {
    ...row,
    paid: ["PAID", "REFUND_PENDING", "REFUNDED"].includes(row.paymentStatus),
    paidAmount: Number(row.total),
    refundRule: { percent, minHours: cutoff },
    policyNote:
      percent > 0
        ? `${percent}% of the fare is refunded when you cancel at least ${cutoff} hours before departure; after that nothing is refunded.`
        : "Bus tickets aren’t refundable; cancelling releases the seats.",
  };
}

/** What cancelling would do now: whether it is allowed and the refund it would open. */
function evaluate(service, booking) {
  const now = nepalDateTime();
  const status = booking.status;
  let blockedReason = null;
  if (!OPEN_STATUSES[service].includes(status)) {
    blockedReason = status === "CANCELLED" ? "This booking is already cancelled." : "This booking can no longer be cancelled.";
  } else if (booking.startsAt && booking.startsAt <= now) {
    blockedReason = service === "hotel" ? "Check-in time has passed, so the reservation can’t be cancelled online." : "The departure time has passed, so the booking can’t be cancelled online.";
  }
  const hoursLeft = booking.startsAt ? hoursBetween(now, booking.startsAt) : null;
  const rule = booking.refundRule;
  const withinWindow = rule.minHours === undefined || (hoursLeft !== null && hoursLeft >= rule.minHours);
  const alreadyRefunding = ["REFUND_PENDING", "REFUNDED"].includes(booking.paymentStatus);
  const refundAmount = booking.paid && !alreadyRefunding && withinWindow ? roundMoney((booking.paidAmount * rule.percent) / 100) : 0;
  return {
    service,
    reference: booking.reference,
    status,
    cancellable: !blockedReason,
    blockedReason,
    paid: booking.paid,
    paidAmount: booking.paid ? booking.paidAmount : 0,
    refundAmount,
    currency: booking.currency,
    hoursUntilStart: hoursLeft === null ? null : Math.round(hoursLeft * 10) / 10,
    policyNote: booking.policyNote,
  };
}

function serviceAndReference(service, value) {
  if (!SERVICES.includes(service)) throw new HttpError(404, "Booking not found.");
  const reference = String(value || "").trim().toUpperCase();
  if (!BOOKING_PATTERNS[service].test(reference)) throw new HttpError(404, "Booking not found.");
  return reference;
}

function assertOwner(booking, customerId) {
  if (!booking || booking.userId === null || Number(booking.userId) !== customerId) throw new HttpError(404, "Booking not found.");
}

/** Applies a cancellation inside the caller's transaction. */
async function applyCancellation(connection, service, booking, outcome, { by, reason, refundAmount = outcome.refundAmount }) {
  await connection.execute(
    `UPDATE ${TABLES[service]} SET ${STATUS_COLUMN[service]} = 'CANCELLED', cancelled_at = NOW(), cancel_reason = ? WHERE id = ?`,
    [reason.slice(0, 255), booking.id],
  );
  let refund = null;
  if (booking.paid && refundAmount > 0) {
    refund = await openRefundRequest(connection, {
      bookingType: service,
      bookingId: booking.id,
      bookingReference: booking.reference,
      userId: booking.userId,
      paidAmount: booking.paidAmount,
      refundAmount,
      currency: booking.currency,
      reason: `Cancelled by the ${by}: ${reason}`,
      policyNote: booking.policyNote,
      requestedBy: by,
    });
  } else if (!booking.paid) {
    await cancelPendingPayments(connection, service, booking.id, "Booking cancelled before payment");
  }
  if (by !== "customer") {
    await Notification.create(connection, {
      userId: booking.userId,
      category: "booking",
      title: `Booking ${booking.reference} cancelled`,
      body: `${reason}${refund ? ` A refund of ${money(booking.currency, refund.refundAmount)} is waiting for approval.` : ""}`,
      link: BOOKING_LINKS[service](booking.reference),
    });
  }
  return { reference: booking.reference, status: "CANCELLED", refund };
}

/* ---------- Customers ---------- */

export async function cancellationPreview(serviceValue, referenceValue, customerId) {
  const service = String(serviceValue);
  const reference = serviceAndReference(service, referenceValue);
  const booking = await loadBooking(pool, service, "reference", reference, { lock: false });
  assertOwner(booking, customerId);
  return evaluate(service, booking);
}

export async function cancelForCustomer(serviceValue, referenceValue, customerId, { reason, expectedRefund } = {}) {
  const service = String(serviceValue);
  const reference = serviceAndReference(service, referenceValue);
  const why = String(reason || "").trim().slice(0, 255) || "Cancelled by the customer";
  return inTransaction(async (connection) => {
    const booking = await loadBooking(connection, service, "reference", reference, { lock: true });
    assertOwner(booking, customerId);
    const outcome = evaluate(service, booking);
    if (!outcome.cancellable) throw new HttpError(409, outcome.blockedReason);
    // The customer confirmed a specific refund; if the policy result changed since (e.g. the window just closed), ask again.
    if (expectedRefund !== undefined && expectedRefund !== null && Math.abs(Number(expectedRefund) - outcome.refundAmount) > 0.005) {
      throw new HttpError(409, `The refund for cancelling now is ${money(outcome.currency, outcome.refundAmount)}. Review it and confirm again.`);
    }
    return { ...(await applyCancellation(connection, service, booking, outcome, { by: "customer", reason: why })), policyNote: outcome.policyNote };
  });
}

/* ---------- Administrators and providers ---------- */

/**
 * Cancels on behalf of Tripzo or the operator. refund: "policy" applies the customer policy, "full" refunds
 * everything paid (used when the service itself is cancelled), "none" refunds nothing.
 */
export async function cancelByStaff(connection, service, bookingId, { by, reason, refund = "full" }) {
  const booking = await loadBooking(connection, service, "id", bookingId, { lock: true });
  if (!booking) throw new HttpError(404, "Booking not found.");
  if (!OPEN_STATUSES[service].includes(booking.status)) throw new HttpError(409, "Only an open booking can be cancelled.");
  const outcome = evaluate(service, booking);
  const alreadyRefunding = ["REFUND_PENDING", "REFUNDED"].includes(booking.paymentStatus);
  const refundAmount = alreadyRefunding ? 0 : refund === "full" ? (booking.paid ? booking.paidAmount : 0) : refund === "none" ? 0 : outcome.refundAmount;
  return applyCancellation(connection, service, booking, outcome, { by, reason, refundAmount });
}

export async function adminCancelBooking(serviceValue, idValue, { reason, refund = "policy" } = {}) {
  const service = String(serviceValue);
  if (!SERVICES.includes(service)) throw new HttpError(400, "Choose a flight, hotel or bus booking.");
  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(404, "Booking not found.");
  const why = String(reason || "").trim().slice(0, 255);
  if (why.length < 3) throw new HttpError(400, "Give a reason; the customer will see it.");
  if (!["policy", "full", "none"].includes(refund)) throw new HttpError(400, "Choose how much to refund.");
  return inTransaction((connection) => cancelByStaff(connection, service, id, { by: "admin", reason: why, refund }));
}

export async function adminCancellationPreview(serviceValue, idValue) {
  const service = String(serviceValue);
  if (!SERVICES.includes(service)) throw new HttpError(400, "Choose a flight, hotel or bus booking.");
  const booking = await loadBooking(pool, service, "id", Number(idValue), { lock: false });
  if (!booking) throw new HttpError(404, "Booking not found.");
  return evaluate(service, booking);
}
