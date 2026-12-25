import { randomBytes } from "node:crypto";

import pool from "../db.js";
import HttpError from "../utils/HttpError.js";

/*
 * The payment ledger: one row per payment attempt or refund, for every service. Nothing here moves money;
 * providers are the built-in simulation, the eSewa/Khalti sandboxes, or cash a driver or desk recorded.
 */

export const newTransactionReference = () => `TXN-${randomBytes(8).toString("hex").toUpperCase()}`;
export const TRANSACTION_REFERENCE = /^TXN-[A-F0-9]{16}$/;

const COLUMNS = `t.id, t.transaction_reference AS transactionReference, t.booking_type AS bookingType, t.booking_id AS bookingId,
  t.booking_reference AS bookingReference, t.user_id AS userId, t.transaction_type AS transactionType, t.provider,
  t.amount, t.currency, t.status, t.gateway_reference AS gatewayReference, t.failure_reason AS failureReason,
  t.related_transaction_id AS relatedTransactionId, t.completed_at AS completedAt, t.created_at AS createdAt`;

const mapRow = (row) => (row ? { ...row, id: Number(row.id), bookingId: Number(row.bookingId), amount: Number(row.amount) } : null);

const PaymentTransaction = {
  /** Records a new pending attempt; an older attempt still pending on the same booking is closed as replaced. */
  async start(connection, { bookingType, bookingId, bookingReference, userId, provider, amount, currency, gatewayReference = null, transactionReference = null }) {
    await connection.execute(
      `UPDATE payment_transactions SET status = 'CANCELLED', failure_reason = 'Replaced by a newer payment attempt', completed_at = NOW()
       WHERE booking_type = ? AND booking_id = ? AND transaction_type = 'payment' AND status = 'PENDING'`,
      [bookingType, bookingId],
    );
    const reference = transactionReference || newTransactionReference();
    await connection.execute(
      `INSERT INTO payment_transactions (transaction_reference, booking_type, booking_id, booking_reference, user_id, transaction_type,
                                         provider, amount, currency, status, gateway_reference)
       VALUES (?, ?, ?, ?, ?, 'payment', ?, ?, ?, 'PENDING', ?)`,
      [reference, bookingType, bookingId, bookingReference, userId || null, provider, amount, currency, gatewayReference],
    );
    return reference;
  },

  /**
   * Closes the attempt a gateway (or the simulation) answered: SUCCESS, FAILED or CANCELLED. A gateway can still
   * complete an attempt that was closed when its booking was cancelled; that money must show as received.
   */
  async settle(connection, { bookingType, bookingId, provider, attemptReference, status, finalReference = null, reason = null }) {
    await connection.execute(
      `UPDATE payment_transactions
       SET status = ?, failure_reason = ?, gateway_reference = COALESCE(?, gateway_reference), completed_at = NOW()
       WHERE booking_type = ? AND booking_id = ? AND provider = ? AND gateway_reference = ? AND transaction_type = 'payment'
         AND status IN ('PENDING'${status === "SUCCESS" ? ", 'CANCELLED'" : ""})`,
      [status, reason, finalReference, bookingType, bookingId, provider, attemptReference],
    );
  },

  /** A payment that completed at once: cash recorded by a driver or the front desk. */
  async recordCompleted(connection, { bookingType, bookingId, bookingReference, userId, provider, amount, currency, note = null }) {
    const reference = newTransactionReference();
    await connection.execute(
      `INSERT INTO payment_transactions (transaction_reference, booking_type, booking_id, booking_reference, user_id, transaction_type,
                                         provider, amount, currency, status, gateway_reference, failure_reason, completed_at)
       VALUES (?, ?, ?, ?, ?, 'payment', ?, ?, ?, 'SUCCESS', ?, NULL, NOW())`,
      [reference, bookingType, bookingId, bookingReference, userId || null, provider, amount, currency, note],
    );
    return reference;
  },

  /** The booking's successful payment (or one already waiting for its refund), locked for the caller's transaction. */
  async paidPayment(connection, bookingType, bookingId) {
    const [rows] = await connection.execute(
      `SELECT ${COLUMNS} FROM payment_transactions t
       WHERE t.booking_type = ? AND t.booking_id = ? AND t.transaction_type = 'payment' AND t.status IN ('SUCCESS','REFUND_PENDING')
       ORDER BY t.id DESC LIMIT 1 FOR UPDATE`,
      [bookingType, bookingId],
    );
    return mapRow(rows[0]);
  },

  async setStatus(connection, id, status) {
    await connection.execute("UPDATE payment_transactions SET status = ? WHERE id = ?", [status, id]);
  },

  /** Cancels any attempt still pending on a booking that was cancelled before it was paid. */
  async cancelPending(connection, bookingType, bookingId, reason) {
    await connection.execute(
      `UPDATE payment_transactions SET status = 'CANCELLED', failure_reason = ?, completed_at = NOW()
       WHERE booking_type = ? AND booking_id = ? AND transaction_type = 'payment' AND status = 'PENDING'`,
      [reason, bookingType, bookingId],
    );
  },

  /** Writes the (simulated) refund itself and marks the original payment REFUNDED. */
  async recordRefund(connection, payment, amount) {
    const reference = newTransactionReference();
    const [result] = await connection.execute(
      `INSERT INTO payment_transactions (transaction_reference, booking_type, booking_id, booking_reference, user_id, transaction_type,
                                         provider, amount, currency, status, related_transaction_id, completed_at)
       VALUES (?, ?, ?, ?, ?, 'refund', ?, ?, ?, 'REFUNDED', ?, NOW())`,
      [reference, payment.bookingType, payment.bookingId, payment.bookingReference, payment.userId, payment.provider, amount, payment.currency, payment.id],
    );
    await this.setStatus(connection, payment.id, "REFUNDED");
    return { id: result.insertId, reference };
  },

  async listForUser(userId) {
    const [rows] = await pool.execute(`SELECT ${COLUMNS} FROM payment_transactions t WHERE t.user_id = ? ORDER BY t.id DESC LIMIT 200`, [userId]);
    return rows.map(mapRow);
  },

  async listForBooking(bookingType, bookingId) {
    const [rows] = await pool.execute(
      `SELECT ${COLUMNS} FROM payment_transactions t WHERE t.booking_type = ? AND t.booking_id = ? ORDER BY t.id`,
      [bookingType, bookingId],
    );
    return rows.map(mapRow);
  },

  async listAll({ status = "", bookingType = "", search = "" } = {}) {
    const where = [];
    const params = [];
    if (status) {
      where.push("t.status = ?");
      params.push(status);
    }
    if (bookingType) {
      where.push("t.booking_type = ?");
      params.push(bookingType);
    }
    if (search) {
      where.push("(t.transaction_reference LIKE ? OR t.booking_reference LIKE ? OR u.email LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const [rows] = await pool.execute(
      `SELECT ${COLUMNS}, u.full_name AS customerName, u.email AS customerEmail
       FROM payment_transactions t LEFT JOIN users u ON u.id = t.user_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY t.id DESC LIMIT 1000`,
      params,
    );
    return rows.map(mapRow);
  },

  /** A receipt for one transaction. Customers see only their own (anyone else gets 404). */
  async receipt(reference, userId = null) {
    if (!TRANSACTION_REFERENCE.test(String(reference))) throw new HttpError(404, "Receipt not found.");
    const [rows] = await pool.execute(
      `SELECT ${COLUMNS}, u.full_name AS customerName, u.email AS customerEmail,
              rel.transaction_reference AS relatedReference
       FROM payment_transactions t
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN payment_transactions rel ON rel.id = t.related_transaction_id
       WHERE t.transaction_reference = ? LIMIT 1`,
      [reference],
    );
    const row = mapRow(rows[0]);
    if (!row || (userId !== null && Number(row.userId) !== Number(userId))) throw new HttpError(404, "Receipt not found.");
    return row;
  },
};

export default PaymentTransaction;
