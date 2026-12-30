import { randomBytes } from "node:crypto";

import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Booking from "../models/Booking.js";
import BusBooking from "../models/BusBooking.js";
import HotelReservation from "../models/HotelReservation.js";
import Notification from "../models/Notification.js";
import PaymentTransaction, { newTransactionReference } from "../models/PaymentTransaction.js";
import TaxiBooking from "../models/TaxiBooking.js";
import { refundLatePayment } from "./refunds.js";
import { afterRidePaid } from "./taxiDispatch.js";
import {
  PROVIDERS,
  esewaForm,
  esewaStatus,
  khaltiInitiate,
  khaltiStatus,
  readEsewaResponse,
} from "./paymentGateways.js";

/*
 * One payment workflow for every service. The built-in simulated checkout is always available (it never
 * moves money); the eSewa and Khalti sandboxes are offered too when configured. Each service supplies an
 * adapter that knows how to read its booking, record an attempt and confirm the booking once paid. Every
 * attempt is written to payment_transactions in the same database transaction as the booking change.
 */

const LEDGER_STATUS = { paid: "SUCCESS", failed: "FAILED", cancelled: "CANCELLED" };

/** Tells the customer how a payment attempt ended, inside the transaction that recorded it. */
async function notifyPayment(connection, { userId, outcome, label, reference, basePath, amount, currency }) {
  if (outcome === "paid") {
    await Notification.create(connection, {
      userId,
      category: "payment",
      title: `Payment received for your ${label.replace(/^Tripzo /, "")}`,
      body: `${currency} ${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })} (simulated, no real money moved). Booking ${reference} is confirmed.`,
      link: `${basePath}/${reference}`,
    });
  } else if (outcome === "failed") {
    await Notification.create(connection, {
      userId,
      category: "payment",
      title: "Payment failed",
      body: `The payment for booking ${reference} did not go through. You can try again from the booking page.`,
      link: `${basePath}/${reference}`,
    });
  }
}

/** Adapter for hotel, taxi and bus bookings, whose payment attempts live in `service_payments`. */
function ledgerAdapter({ type, table, label, pattern, basePath, totalColumn, dueExpression, onPaid, beforePay, load, ownerOnly = false, ownerId, payableStatuses = ["PENDING"] }) {
  const selectBooking = `SELECT b.id, b.booking_reference AS reference, b.user_id AS userId, b.status, b.${totalColumn} AS total,
                                ${dueExpression} AS due, b.currency, b.payment_status AS paymentStatus, b.created_at AS createdAt
                         FROM ${table} b WHERE b.booking_reference = ? LIMIT 1 FOR UPDATE`;

  const normalize = (row) => ({ ...row, total: Number(row.total), due: Number(row.due) });
  const isPayable = (booking) => payableStatuses.includes(booking.status) && booking.due > 0;

  async function lock(connection, reference) {
    const [rows] = await connection.execute(selectBooking, [reference]);
    if (!rows.length) throw new HttpError(404, "Booking not found.");
    return normalize(rows[0]);
  }

  async function lockLedger(connection, bookingId) {
    const [rows] = await connection.execute(
      `SELECT amount, provider, payment_status AS paymentStatus, transaction_reference AS transactionReference
       FROM service_payments WHERE booking_type = ? AND booking_id = ? LIMIT 1 FOR UPDATE`,
      [type, bookingId],
    );
    return rows[0] || null;
  }

  async function upsertLedger(connection, booking, { provider, status, transactionReference }) {
    await connection.execute(
      `INSERT INTO service_payments (booking_type, booking_id, amount, currency, provider, payment_status, transaction_reference)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE amount = VALUES(amount), currency = VALUES(currency), provider = VALUES(provider),
         payment_status = VALUES(payment_status), transaction_reference = VALUES(transaction_reference)`,
      [type, booking.id, booking.due, booking.currency, provider, status, transactionReference],
    );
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

  return {
    type,
    label,
    pattern,
    basePath,
    ownerOnly,
    ownerId,
    load,

    async target(reference) {
      const [rows] = await pool.execute(
        `SELECT b.status, ${dueExpression} AS due, b.currency, sp.provider, sp.payment_status AS ledgerStatus,
                sp.transaction_reference AS transactionReference, sp.amount AS ledgerAmount
         FROM ${table} b
         LEFT JOIN service_payments sp ON sp.booking_type = ? AND sp.booking_id = b.id
         WHERE b.booking_reference = ? LIMIT 1`,
        [type, reference],
      );
      if (!rows.length) return null;
      const row = rows[0];
      return {
        amount: Number(row.due),
        currency: row.currency,
        payable: payableStatuses.includes(row.status) && Number(row.due) > 0,
        paid: ["SUCCESS", "REFUND_PENDING", "REFUNDED"].includes(row.ledgerStatus),
        provider: row.provider,
        paymentStatus: row.ledgerStatus,
        transactionReference: row.transactionReference,
        paymentAmount: row.ledgerAmount === null ? null : Number(row.ledgerAmount),
      };
    },

    recordStart(reference, { provider, transactionReference }) {
      return inTransaction(async (connection) => {
        const booking = await lock(connection, reference);
        if (!isPayable(booking)) throw new HttpError(409, "This booking is not waiting for payment.");
        const ledger = await lockLedger(connection, booking.id);
        if (ledger?.paymentStatus === "SUCCESS") throw new HttpError(409, "This booking is already paid.");
        if (beforePay) await beforePay(connection, booking);
        await upsertLedger(connection, booking, { provider, status: "PENDING", transactionReference });
        await connection.execute(`UPDATE ${table} SET payment_status = 'PENDING' WHERE id = ? AND payment_status = 'FAILED'`, [booking.id]);
        await PaymentTransaction.start(connection, {
          bookingType: type,
          bookingId: booking.id,
          bookingReference: booking.reference,
          userId: booking.userId,
          provider,
          amount: booking.due,
          currency: booking.currency,
          gatewayReference: transactionReference,
          transactionReference: provider === "simulated" ? transactionReference : null,
        });
      });
    },

    async settle(reference, { provider, transactionReference, outcome, gatewayReference, reason = null }) {
      await inTransaction(async (connection) => {
        const booking = await lock(connection, reference);
        const ledger = await lockLedger(connection, booking.id);
        if (["SUCCESS", "REFUND_PENDING", "REFUNDED"].includes(ledger?.paymentStatus)) {
          outcome = "paid";
          return;
        }
        if (!ledger || ledger.provider !== provider || ledger.transactionReference !== transactionReference) {
          throw new HttpError(409, "A newer payment attempt replaced this one. Check the booking and try again.");
        }
        // Why a payment can't be used: the booking was cancelled, or its hold expired and the place was resold.
        let unusable = null;
        if (outcome === "paid") {
          if (booking.status === "CANCELLED") unusable = "This booking was cancelled before the payment completed.";
          else if (beforePay && isPayable(booking)) {
            try {
              await beforePay(connection, booking);
            } catch (error) {
              if (!(error instanceof HttpError)) throw error;
              unusable = error.message;
            }
          }
          // Nothing was charged in the simulation, so it is simply refused; a gateway payment has to be refunded.
          if (unusable && provider === "simulated") throw new HttpError(409, unusable);
          await connection.execute(
            "UPDATE service_payments SET payment_status = 'SUCCESS', transaction_reference = ? WHERE booking_type = ? AND booking_id = ?",
            [gatewayReference, type, booking.id],
          );
          if (!unusable) await onPaid(connection, booking, Number(ledger.amount));
        } else if (LEDGER_STATUS[outcome] && ledger.paymentStatus === "PENDING") {
          await connection.execute("UPDATE service_payments SET payment_status = ? WHERE booking_type = ? AND booking_id = ?", [LEDGER_STATUS[outcome], type, booking.id]);
          if (outcome === "failed") {
            await connection.execute(`UPDATE ${table} SET payment_status = 'FAILED' WHERE id = ? AND payment_status = 'PENDING'`, [booking.id]);
          }
        }
        if (outcome === "paid" || (LEDGER_STATUS[outcome] && ledger.paymentStatus === "PENDING")) {
          await PaymentTransaction.settle(connection, {
            bookingType: type,
            bookingId: booking.id,
            provider,
            attemptReference: transactionReference,
            status: LEDGER_STATUS[outcome],
            finalReference: outcome === "paid" && provider !== "simulated" ? gatewayReference : null,
            reason,
          });
          if (unusable) {
            if (booking.status !== "CANCELLED") {
              await connection.execute(`UPDATE ${table} SET status = 'CANCELLED', cancelled_at = NOW(), cancel_reason = ? WHERE id = ?`, [unusable.slice(0, 255), booking.id]);
            }
            if (type === "hotel") await connection.execute("UPDATE hotel_reservations SET amount_paid = ? WHERE id = ?", [ledger.amount, booking.id]);
            await refundLatePayment(connection, {
              bookingType: type,
              bookingId: booking.id,
              bookingReference: booking.reference,
              userId: booking.userId,
              amount: Number(ledger.amount),
              currency: booking.currency,
              reason: unusable,
            });
          } else {
            await notifyPayment(connection, { userId: booking.userId, outcome, label, reference, basePath, amount: ledger.amount, currency: booking.currency });
          }
        }
      });
      return { outcome, booking: await load(reference) };
    },
  };
}

const ADAPTERS = {
  flight: {
    type: "flight",
    label: "Tripzo demo flight",
    pattern: /^TZ-DEMO-[A-F0-9]{20}$/,
    basePath: "/flights/booking",
    ownerOnly: true,
    ownerId: (reference) => Booking.ownerId(reference),
    load: (reference) => Booking.getByReference(reference),
    async target(reference) {
      const target = await Booking.paymentTarget(reference);
      if (!target) return null;
      return {
        ...target,
        payable: target.status === "PENDING_PAYMENT",
        paid: ["SUCCESS", "REFUND_PENDING", "REFUNDED"].includes(target.paymentStatus),
      };
    },
    async recordStart(reference, attempt) {
      await Booking.assertSeatsStillHeld(reference);
      return Booking.recordGatewayStart(reference, attempt);
    },
    settle: (reference, result) => Booking.settleGatewayPayment(reference, result),
  },

  hotel: ledgerAdapter({
    type: "hotel",
    table: "hotel_reservations",
    label: "Tripzo hotel stay",
    pattern: /^HTL-[A-F0-9]{24}$/,
    basePath: "/stays/booking",
    ownerOnly: true,
    ownerId: (reference) => HotelReservation.ownerId(reference),
    totalColumn: "total_amount",
    dueExpression: "b.amount_due_now",
    load: (reference) => HotelReservation.getByReference(reference),
    beforePay: (connection, booking) => HotelReservation.assertRoomsStillHeld(connection, booking.id),
    async onPaid(connection, booking, amount) {
      const fullyPaid = amount >= booking.total - 0.005;
      await connection.execute(
        "UPDATE hotel_reservations SET status = IF(status = 'PENDING', 'CONFIRMED', status), amount_paid = ?, payment_status = ? WHERE id = ?",
        [amount, fullyPaid ? "PAID" : "PARTIALLY_PAID", booking.id],
      );
    },
  }),

  taxi: ledgerAdapter({
    type: "taxi",
    table: "taxi_bookings",
    label: "Tripzo taxi ride",
    pattern: /^TAX-[A-F0-9]{24}$/,
    basePath: "/taxi/booking",
    ownerOnly: true,
    ownerId: (reference) => TaxiBooking.ownerId(reference),
    totalColumn: "fare",
    dueExpression: "CASE WHEN b.payment_method = 'online' THEN b.fare ELSE 0 END",
    // Online rides are paid before a driver is searched for; legacy fixed-route bookings used PENDING.
    payableStatuses: ["REQUESTED", "PENDING"],
    load: (reference) => TaxiBooking.getByReference(reference),
    onPaid: (connection, booking) => afterRidePaid(connection, booking.id),
  }),

  bus: ledgerAdapter({
    type: "bus",
    table: "bus_bookings",
    label: "Tripzo bus ticket",
    pattern: /^BUS-[A-F0-9]{24}$/,
    basePath: "/buses/booking",
    ownerOnly: true,
    ownerId: (reference) => BusBooking.ownerId(reference),
    totalColumn: "total_amount",
    dueExpression: "b.total_amount",
    load: (reference) => BusBooking.getByReference(reference),
    beforePay: (connection, booking) => BusBooking.assertSeatsStillHeld(connection, booking.id),
    async onPaid(connection, booking) {
      await connection.execute("UPDATE bus_bookings SET status = IF(status = 'PENDING', 'CONFIRMED', status), payment_status = 'PAID' WHERE id = ?", [booking.id]);
    },
  }),
};

export function checkoutAdapter(service) {
  const adapter = ADAPTERS[String(service || "")];
  if (!adapter) throw new HttpError(404, "Unknown booking type.");
  return adapter;
}

/**
 * Every booking belongs to a customer account, so only that customer may pay for it.
 * Anyone else gets the same "not found" as for a missing booking.
 */
export async function assertCheckoutOwner(adapter, reference, customerId) {
  const owner = await adapter.ownerId(reference);
  if (owner === undefined || owner === null || owner !== customerId) throw new HttpError(404, "Booking not found.");
}

export function checkoutReference(adapter, value) {
  const reference = String(value || "").trim().toUpperCase();
  if (!adapter.pattern.test(reference)) throw new HttpError(400, "A valid booking reference is required.");
  return reference;
}

function paymentProvider(value) {
  const provider = String(value || "").trim().toLowerCase();
  if (provider !== "simulated" && !PROVIDERS.includes(provider)) throw new HttpError(400, "Choose a payment method.");
  return provider;
}

/** The public origin the gateways send the traveller back to. */
function appOrigin(origin) {
  const candidate = String(process.env.APP_URL || "").trim() || origin || "";
  try {
    const url = new URL(candidate);
    if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
  } catch {
    // Falls through to the error below.
  }
  throw new HttpError(503, "APP_URL is not configured, so the payment return address is unknown.");
}

export async function startPayment(adapter, reference, providerValue, requestOrigin) {
  const provider = paymentProvider(providerValue);
  const target = await adapter.target(reference);
  if (!target) throw new HttpError(404, "Booking not found.");
  if (target.paid) throw new HttpError(409, "This booking is already paid.");
  if (!target.payable) throw new HttpError(409, "This booking is not waiting for payment.");
  if (provider === "simulated") {
    const transactionReference = newTransactionReference();
    await adapter.recordStart(reference, { provider, transactionReference });
    return { provider, method: "simulated", transactionReference, amount: target.amount, currency: target.currency };
  }
  if (target.currency !== "NPR") {
    throw new HttpError(409, "eSewa and Khalti accept Nepali rupees only. This booking is not priced in NPR.");
  }

  const origin = appOrigin(requestOrigin);
  const bookingUrl = `${origin}${adapter.basePath}/${reference}`;

  if (provider === "esewa") {
    const transactionUuid = `${reference}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const form = esewaForm({ transactionUuid, amount: target.amount, successUrl: bookingUrl, failureUrl: `${bookingUrl}?payment=esewa-failed` });
    await adapter.recordStart(reference, { provider, transactionReference: transactionUuid });
    return { provider, method: "form", ...form };
  }

  const { pidx, paymentUrl } = await khaltiInitiate({
    reference,
    amount: target.amount,
    returnUrl: bookingUrl,
    websiteUrl: origin,
    name: adapter.label,
  });
  await adapter.recordStart(reference, { provider, transactionReference: pidx });
  return { provider, method: "redirect", url: paymentUrl };
}

export async function verifyPayment(adapter, reference, body = {}) {
  const provider = paymentProvider(body.provider);
  if (provider === "simulated") throw new HttpError(400, "Simulated payments are completed on Tripzo, not verified with a gateway.");
  const target = await adapter.target(reference);
  if (!target) throw new HttpError(404, "Booking not found.");
  if (target.paid) return { outcome: "paid", booking: await adapter.load(reference) };
  if (target.provider !== provider || !target.transactionReference) {
    throw new HttpError(409, `No ${provider === "esewa" ? "eSewa" : "Khalti"} payment was started for this booking.`);
  }
  if (target.paymentStatus === "FAILED") return { outcome: "failed", booking: await adapter.load(reference) };

  const amount = target.paymentAmount ?? target.amount;
  let result;
  if (provider === "esewa") {
    if (body.data) {
      const response = readEsewaResponse(body.data);
      if (response.transactionUuid !== target.transactionReference || Number(response.totalAmount) !== Number(amount)) {
        throw new HttpError(409, "This eSewa response belongs to a different payment attempt or amount.");
      }
    }
    result = await esewaStatus({ transactionUuid: target.transactionReference, amount });
  } else {
    const pidx = body.pidx ? String(body.pidx) : null;
    if (pidx && pidx !== target.transactionReference) {
      throw new HttpError(409, "This Khalti response belongs to a different payment attempt.");
    }
    result = await khaltiStatus({ pidx: target.transactionReference, amount });
  }

  // The gateway sent the traveller back through its cancel/failure address. The status API can still say
  // "pending" for an abandoned attempt, so close it; a completed payment is never overridden.
  const outcome = body.cancelled === true && result.outcome === "pending" ? "failed" : result.outcome;
  const settled = await adapter.settle(reference, {
    provider,
    transactionReference: target.transactionReference,
    outcome,
    gatewayReference: result.gatewayReference,
  });
  return { ...settled, gatewayStatus: result.gatewayStatus };
}

const SIMULATED_OUTCOMES = {
  success: { outcome: "paid" },
  failure: { outcome: "failed", reason: "Declined in the payment simulation" },
  cancel: { outcome: "cancelled", reason: "Cancelled by the customer" },
};

/**
 * Finishes a simulated checkout started with startPayment(..., "simulated"). The customer chooses the result
 * (approve, decline or cancel) so every path can be exercised; no money is involved in any of them.
 */
export async function completeSimulatedPayment(adapter, reference, body = {}) {
  const choice = SIMULATED_OUTCOMES[String(body.outcome || "")];
  if (!choice) throw new HttpError(400, "Choose whether to approve, decline or cancel the simulated payment.");
  const transactionReference = String(body.transactionReference || "").trim().toUpperCase();
  const target = await adapter.target(reference);
  if (!target) throw new HttpError(404, "Booking not found.");
  if (target.paid) return { outcome: "paid", booking: await adapter.load(reference) };
  if (target.provider !== "simulated" || target.transactionReference !== transactionReference) {
    throw new HttpError(409, "This payment attempt was replaced or has ended. Start the payment again.");
  }
  if (target.paymentStatus !== "PENDING") {
    throw new HttpError(409, "This payment attempt has already ended. Start a new one to try again.");
  }
  return adapter.settle(reference, {
    provider: "simulated",
    transactionReference,
    outcome: choice.outcome,
    gatewayReference: transactionReference,
    reason: choice.reason || null,
  });
}

/** One-step approval kept for older screens: a simulated checkout that is approved straight away. */
export async function demoPayment(adapter, reference) {
  const started = await startPayment(adapter, reference, "simulated");
  const { booking } = await completeSimulatedPayment(adapter, reference, { outcome: "success", transactionReference: started.transactionReference });
  return booking;
}
