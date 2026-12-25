import { randomBytes } from "node:crypto";

import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Notification from "../models/Notification.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import { BOOKING_LINKS } from "./bookingLinks.js";

/*
 * Refunds are simulated: approving one records a refund transaction, no money moves. Every refund starts as a
 * pending request (the payment shows "refund pending") and needs an administrator's approval or rejection.
 */

const BOOKING_TABLES = { flight: "bookings", hotel: "hotel_reservations", taxi: "taxi_bookings", bus: "bus_bookings" };

export const newRefundReference = () => `RFD-${randomBytes(6).toString("hex").toUpperCase()}`;

async function setLedgerStatus(connection, bookingType, bookingId, status) {
  if (bookingType === "flight") {
    await connection.execute("UPDATE demo_payments SET payment_status = ? WHERE booking_id = ?", [status, bookingId]);
  } else {
    await connection.execute("UPDATE service_payments SET payment_status = ? WHERE booking_type = ? AND booking_id = ?", [status, bookingType, bookingId]);
  }
}

async function setBookingPaymentStatus(connection, bookingType, bookingId, status) {
  if (bookingType === "flight") return;
  await connection.execute(`UPDATE ${BOOKING_TABLES[bookingType]} SET payment_status = ? WHERE id = ?`, [status, bookingId]);
}

/** A booking cancelled before it was paid: its open payment attempts are closed as cancelled. */
export async function cancelPendingPayments(connection, bookingType, bookingId, reason) {
  await PaymentTransaction.cancelPending(connection, bookingType, bookingId, reason);
  if (bookingType === "flight") {
    await connection.execute("UPDATE demo_payments SET payment_status = 'CANCELLED' WHERE booking_id = ? AND payment_status = 'PENDING'", [bookingId]);
  } else {
    await connection.execute(
      "UPDATE service_payments SET payment_status = 'CANCELLED' WHERE booking_type = ? AND booking_id = ? AND payment_status = 'PENDING'",
      [bookingType, bookingId],
    );
  }
}

const money = (currency, amount) => `${currency} ${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/**
 * Opens a refund request for a cancelled, paid booking, inside the caller's transaction. Marks the payment
 * REFUND_PENDING everywhere it is shown. A zero refund (non-refundable fare, late cancellation) opens nothing.
 */
export async function openRefundRequest(connection, { bookingType, bookingId, bookingReference, userId, paidAmount, refundAmount, currency, reason, policyNote = null, requestedBy = "customer" }) {
  const amount = Math.max(0, Math.min(Number(refundAmount) || 0, Number(paidAmount) || 0));
  if (!(amount > 0)) return null;
  const payment = await PaymentTransaction.paidPayment(connection, bookingType, bookingId);
  if (payment) await PaymentTransaction.setStatus(connection, payment.id, "REFUND_PENDING");
  await setLedgerStatus(connection, bookingType, bookingId, "REFUND_PENDING");
  await setBookingPaymentStatus(connection, bookingType, bookingId, "REFUND_PENDING");

  const refundReference = newRefundReference();
  await connection.execute(
    `INSERT INTO refund_requests (refund_reference, booking_type, booking_id, booking_reference, user_id, payment_transaction_id,
                                  paid_amount, refund_amount, currency, reason, policy_note, requested_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [refundReference, bookingType, bookingId, bookingReference, userId || null, payment?.id || null, paidAmount, amount, currency, String(reason).slice(0, 500), policyNote ? String(policyNote).slice(0, 500) : null, requestedBy],
  );
  await Notification.create(connection, {
    userId,
    category: "refund",
    title: "Refund requested",
    body: `${money(currency, amount)} for booking ${bookingReference} is waiting for Tripzo to review it. Refunds are simulated; no real money moves.`,
    link: BOOKING_LINKS[bookingType](bookingReference),
  });
  return { refundReference, refundAmount: amount };
}

/** A gateway payment that arrived for a booking that can no longer be used: the whole amount goes to a refund request. */
export async function refundLatePayment(connection, { bookingType, bookingId, bookingReference, userId, amount, currency, reason }) {
  return openRefundRequest(connection, {
    bookingType,
    bookingId,
    bookingReference,
    userId,
    paidAmount: amount,
    refundAmount: amount,
    currency,
    reason,
    policyNote: "The payment arrived after the booking had ended, so it is refunded in full.",
    requestedBy: "system",
  });
}

/** Approve or reject a pending refund request. Returns the updated request. */
export async function decideRefund(adminId, refundId, { decision, note }) {
  if (!["approve", "reject"].includes(decision)) throw new HttpError(400, "Choose approve or reject.");
  const adminNote = String(note || "").trim().slice(0, 500) || null;
  if (decision === "reject" && !adminNote) throw new HttpError(400, "Give the customer a reason for rejecting the refund.");

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT id, refund_reference AS refundReference, booking_type AS bookingType, booking_id AS bookingId,
              booking_reference AS bookingReference, user_id AS userId, payment_transaction_id AS paymentTransactionId,
              paid_amount AS paidAmount, refund_amount AS refundAmount, currency, status
       FROM refund_requests WHERE id = ? FOR UPDATE`,
      [refundId],
    );
    const request = rows[0];
    if (!request) throw new HttpError(404, "Refund request not found.");
    if (request.status !== "pending") throw new HttpError(409, `This refund was already ${request.status}.`);

    const [paymentRows] = request.paymentTransactionId
      ? await connection.execute(
          `SELECT id, booking_type AS bookingType, booking_id AS bookingId, booking_reference AS bookingReference, user_id AS userId,
                  provider, amount, currency FROM payment_transactions WHERE id = ? FOR UPDATE`,
          [request.paymentTransactionId],
        )
      : [[]];
    const payment = paymentRows[0] || null;

    if (decision === "approve") {
      const refund = payment
        ? await PaymentTransaction.recordRefund(connection, payment, Number(request.refundAmount))
        : await PaymentTransaction.recordRefund(
            connection,
            { id: null, bookingType: request.bookingType, bookingId: request.bookingId, bookingReference: request.bookingReference, userId: request.userId, provider: "simulated", currency: request.currency },
            Number(request.refundAmount),
          );
      await setLedgerStatus(connection, request.bookingType, request.bookingId, "REFUNDED");
      await setBookingPaymentStatus(connection, request.bookingType, request.bookingId, "REFUNDED");
      await connection.execute(
        `UPDATE refund_requests SET status = 'approved', admin_note = ?, decided_by = ?, decided_at = NOW(), refund_transaction_id = ? WHERE id = ?`,
        [adminNote, adminId, refund.id, request.id],
      );
      await Notification.create(connection, {
        userId: request.userId,
        category: "refund",
        title: "Refund approved",
        body: `${money(request.currency, request.refundAmount)} for booking ${request.bookingReference} was refunded (simulated; no real money moved). Receipt ${refund.reference}.`,
        link: "/account?tab=payments",
      });
    } else {
      if (payment) await PaymentTransaction.setStatus(connection, payment.id, "SUCCESS");
      await setLedgerStatus(connection, request.bookingType, request.bookingId, "SUCCESS");
      let paidStatus = "PAID";
      if (request.bookingType === "hotel") {
        const [[hotel]] = await connection.execute("SELECT amount_paid AS paid, total_amount AS total FROM hotel_reservations WHERE id = ?", [request.bookingId]);
        paidStatus = Number(hotel?.paid) >= Number(hotel?.total) - 0.005 ? "PAID" : "PARTIALLY_PAID";
      }
      await setBookingPaymentStatus(connection, request.bookingType, request.bookingId, paidStatus);
      await connection.execute(
        "UPDATE refund_requests SET status = 'rejected', admin_note = ?, decided_by = ?, decided_at = NOW() WHERE id = ?",
        [adminNote, adminId, request.id],
      );
      await Notification.create(connection, {
        userId: request.userId,
        category: "refund",
        title: "Refund not approved",
        body: `The refund for booking ${request.bookingReference} was not approved: ${adminNote}`,
        link: BOOKING_LINKS[request.bookingType](request.bookingReference),
      });
    }
    await connection.commit();
    return { id: Number(request.id), refundReference: request.refundReference, status: decision === "approve" ? "approved" : "rejected" };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

const REFUND_COLUMNS = `r.id, r.refund_reference AS refundReference, r.booking_type AS bookingType, r.booking_reference AS bookingReference,
  r.paid_amount AS paidAmount, r.refund_amount AS refundAmount, r.currency, r.reason, r.policy_note AS policyNote,
  r.requested_by AS requestedBy, r.status, r.admin_note AS adminNote, r.decided_at AS decidedAt, r.created_at AS createdAt,
  rt.transaction_reference AS refundTransactionReference`;

const mapRefund = (row) => ({ ...row, id: Number(row.id), paidAmount: Number(row.paidAmount), refundAmount: Number(row.refundAmount) });

export async function listRefunds({ status = "" } = {}) {
  const [rows] = await pool.execute(
    `SELECT ${REFUND_COLUMNS}, u.full_name AS customerName, u.email AS customerEmail, admin.full_name AS decidedBy
     FROM refund_requests r
     LEFT JOIN users u ON u.id = r.user_id
     LEFT JOIN users admin ON admin.id = r.decided_by
     LEFT JOIN payment_transactions rt ON rt.id = r.refund_transaction_id
     ${status ? "WHERE r.status = ?" : ""}
     ORDER BY r.status = 'pending' DESC, r.id DESC LIMIT 500`,
    status ? [status] : [],
  );
  return rows.map(mapRefund);
}

export async function refundsForUser(userId) {
  const [rows] = await pool.execute(
    `SELECT ${REFUND_COLUMNS} FROM refund_requests r LEFT JOIN payment_transactions rt ON rt.id = r.refund_transaction_id
     WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 100`,
    [userId],
  );
  return rows.map(mapRefund);
}

export async function refundForBooking(bookingType, bookingId) {
  const [rows] = await pool.execute(
    `SELECT ${REFUND_COLUMNS} FROM refund_requests r LEFT JOIN payment_transactions rt ON rt.id = r.refund_transaction_id
     WHERE r.booking_type = ? AND r.booking_id = ? LIMIT 1`,
    [bookingType, bookingId],
  );
  return rows[0] ? mapRefund(rows[0]) : null;
}
