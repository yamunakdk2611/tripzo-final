import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test, { afterEach, beforeEach, mock } from "node:test";

const TEST_PRODUCT_CODE = "EPAYTEST";
const TEST_SECRET = "tripzo-esewa-integration-test-secret";
const originalFetch = globalThis.fetch;
const originalProductCode = process.env.ESEWA_PRODUCT_CODE;
const originalSecretKey = process.env.ESEWA_SECRET_KEY;
const originalKhaltiSecret = process.env.KHALTI_SECRET_KEY;

const state = {
  reference: "TZ-DEMO-0123456789ABCDEF0123",
  amount: 120.5,
  currency: "NPR",
  bookingStatus: "PENDING_PAYMENT",
  paymentStatus: null,
  provider: null,
  transactionReference: null,
  settleCalls: 0,
};

const resetState = () => {
  state.bookingStatus = "PENDING_PAYMENT";
  state.paymentStatus = null;
  state.provider = null;
  state.transactionReference = null;
  state.settleCalls = 0;
};

const busState = {
  reference: "BUS-0123456789ABCDEF01234567",
  amount: 3000,
  status: "PENDING",
  bookingPaymentStatus: "PENDING",
  ledgerStatus: null,
  provider: null,
  transactionReference: null,
  held: true,
  seatChecks: 0,
};

const resetBusState = () => Object.assign(busState, {
  status: "PENDING", bookingPaymentStatus: "PENDING", ledgerStatus: null,
  provider: null, transactionReference: null, held: true, seatChecks: 0,
});

const taxiState = {
  reference: "TAX-0123456789ABCDEF01234567",
  amount: 1200,
  status: "REQUESTED",
  bookingPaymentStatus: "PENDING",
  provider: null,
  transactionReference: null,
  ledgerStatus: null,
  settleCalls: 0,
};

const resetTaxiState = () => Object.assign(taxiState, {
  status: "REQUESTED", bookingPaymentStatus: "PENDING", provider: null,
  transactionReference: null, ledgerStatus: null, settleCalls: 0,
});

const Booking = {
  async ownerId() { return 77; },
  async getByReference(reference) {
    return reference === state.reference ? {
      reference,
      status: state.bookingStatus,
      paymentStatus: state.paymentStatus,
      paymentProvider: state.provider,
      totalAmount: state.amount,
      currency: state.currency,
    } : null;
  },
  async paymentTarget(reference) {
    if (reference !== state.reference) return null;
    return {
      id: 701,
      amount: state.amount,
      currency: state.currency,
      status: state.bookingStatus,
      provider: state.provider,
      paymentStatus: state.paymentStatus,
      transactionReference: state.transactionReference,
      paymentAmount: state.paymentStatus ? state.amount : null,
    };
  },
  async assertSeatsStillHeld() {},
  async recordGatewayStart(reference, attempt) {
    assert.equal(reference, state.reference);
    state.provider = attempt.provider;
    state.transactionReference = attempt.transactionReference;
    state.paymentStatus = "PENDING";
  },
  async settleGatewayPayment(reference, result) {
    assert.equal(reference, state.reference);
    state.settleCalls += 1;
    if (result.outcome === "paid") {
      state.paymentStatus = "SUCCESS";
      if (state.bookingStatus === "PENDING_PAYMENT") state.bookingStatus = "CONFIRMED";
    } else if (result.outcome === "failed") {
      state.paymentStatus = "FAILED";
    } else if (result.outcome === "cancelled") {
      state.paymentStatus = "CANCELLED";
    }
    return { outcome: result.outcome, booking: await this.getByReference(reference) };
  },
};

const paymentDb = {
  async execute(sql, values = []) {
    const q = sql.replace(/\s+/g, " ").trim();
    if (q.startsWith("SELECT b.status, b.total_amount AS due")) return [[{
      status: busState.status, due: busState.amount, currency: "NPR", provider: busState.provider,
      ledgerStatus: busState.ledgerStatus, transactionReference: busState.transactionReference,
      ledgerAmount: busState.ledgerStatus ? busState.amount : null,
    }]];
    if (q.startsWith("SELECT b.status, CASE WHEN b.payment_method = 'online' THEN b.fare ELSE 0 END AS due")) return [[{
      status: taxiState.status, due: taxiState.amount, currency: "NPR", provider: taxiState.provider,
      ledgerStatus: taxiState.ledgerStatus, transactionReference: taxiState.transactionReference,
      ledgerAmount: taxiState.ledgerStatus ? taxiState.amount : null,
    }]];
    return [[]];
  },
  async getConnection() {
    return {
      async beginTransaction() {}, async commit() {}, async rollback() {}, release() {},
      async execute(sql, values = []) {
        const q = sql.replace(/\s+/g, " ").trim();
        if (q.startsWith("SELECT b.id, b.booking_reference AS reference") && q.includes("FROM taxi_bookings")) return [[{
          id: 901, reference: taxiState.reference, userId: 79, status: taxiState.status, total: taxiState.amount,
          due: taxiState.amount, currency: "NPR", paymentStatus: taxiState.bookingPaymentStatus, createdAt: new Date(),
        }]];
        if (q.startsWith("SELECT b.id, b.booking_reference AS reference") && q.includes("FROM bus_bookings")) return [[{
          id: 801, reference: busState.reference, userId: 78, status: busState.status, total: busState.amount,
          due: busState.amount, currency: "NPR", paymentStatus: busState.bookingPaymentStatus, createdAt: new Date(),
        }]];
        if (q.startsWith("SELECT amount, provider, payment_status AS paymentStatus")) {
          const data = values[0] === "taxi" ? taxiState : busState;
          return [data.ledgerStatus ? [{
            amount: data.amount, provider: data.provider, paymentStatus: data.ledgerStatus,
            transactionReference: data.transactionReference,
          }] : []];
        }
        if (q.startsWith("INSERT INTO service_payments")) {
          const [, , amount, currency, provider, status, transactionReference] = values;
          const data = values[0] === "taxi" ? taxiState : busState;
          data.amount = Number(amount); data.provider = provider; data.ledgerStatus = status; data.transactionReference = transactionReference;
          return [{ affectedRows: 1 }];
        }
        if (q.startsWith("UPDATE service_payments SET payment_status = 'SUCCESS'")) {
          const data = values[1] === "taxi" ? taxiState : busState;
          data.ledgerStatus = "SUCCESS"; data.transactionReference = values[0]; data.settleCalls += 1; return [{ affectedRows: 1 }];
        }
        if (q.startsWith("UPDATE service_payments SET payment_status = ?")) {
          const data = values[1] === "taxi" ? taxiState : busState;
          data.ledgerStatus = values[0]; return [{ affectedRows: 1 }];
        }
        if (q.startsWith("UPDATE bus_bookings SET payment_status = 'PENDING'")) {
          busState.bookingPaymentStatus = "PENDING"; return [{ affectedRows: 1 }];
        }
        if (q.startsWith("UPDATE bus_bookings SET payment_status = 'FAILED'")) {
          busState.bookingPaymentStatus = "FAILED"; return [{ affectedRows: 1 }];
        }
        if (q.startsWith("UPDATE bus_bookings SET status = IF(status = 'PENDING', 'CONFIRMED', status)")) {
          if (busState.status === "PENDING") busState.status = "CONFIRMED";
          busState.bookingPaymentStatus = "PAID"; return [{ affectedRows: 1 }];
        }
        if (q.startsWith("UPDATE taxi_bookings SET payment_status = 'PENDING'")) {
          taxiState.bookingPaymentStatus = "PENDING"; return [{ affectedRows: 1 }];
        }
        throw new Error(`Unexpected payment fixture SQL: ${q}`);
      },
    };
  },
};
mock.module("../db.js", { defaultExport: paymentDb });
mock.module("../models/Booking.js", { defaultExport: Booking });
const BusBooking = {
  async ownerId(reference) { return reference === busState.reference ? 78 : undefined; },
  async getByReference(reference) { return reference === busState.reference ? { bookingReference: reference, status: busState.status, paymentStatus: busState.bookingPaymentStatus } : null; },
  async assertSeatsStillHeld() { busState.seatChecks += 1; if (!busState.held) throw new Error("Selected seat was taken."); },
};
mock.module("../models/BusBooking.js", { defaultExport: BusBooking });
mock.module("../models/HotelReservation.js", { defaultExport: {} });
mock.module("../models/Notification.js", { defaultExport: { create: async () => {} } });
mock.module("../models/PaymentTransaction.js", { defaultExport: { start: async () => {}, settle: async () => {} }, namedExports: { newTransactionReference: () => "TXN-0123456789ABCDEF" } });
mock.module("../models/TaxiBooking.js", { defaultExport: {
  async ownerId(reference) { return reference === taxiState.reference ? 79 : undefined; },
  async getByReference(reference) {
    return reference === taxiState.reference ? {
      bookingReference: reference, status: taxiState.status, paymentStatus: taxiState.bookingPaymentStatus,
      totalAmount: taxiState.amount, currency: "NPR",
    } : null;
  },
} });
mock.module("./refunds.js", { namedExports: { refundLatePayment: async () => {} } });
mock.module("./taxiDispatch.js", { namedExports: {
  afterRidePaid: async () => { taxiState.bookingPaymentStatus = "PAID"; },
} });

const [{ checkoutAdapter, startPayment, verifyPayment }, { readEsewaResponse }] = await Promise.all([
  import("./checkout.js?flight-esewa-integration"),
  import("./paymentGateways.js?flight-esewa-integration"),
]);
const flightAdapter = checkoutAdapter("flight");
const busAdapter = checkoutAdapter("bus");
const taxiAdapter = checkoutAdapter("taxi");

function signedResponse(overrides = {}, secret = TEST_SECRET) {
  const data = {
    transaction_code: "ES-REF-007",
    status: "COMPLETE",
    total_amount: String(state.amount),
    transaction_uuid: state.transactionReference,
    product_code: TEST_PRODUCT_CODE,
    signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names",
    ...overrides,
  };
  data.signature = createHmac("sha256", secret)
    .update(data.signed_field_names.split(",").map((name) => `${name}=${data[name] ?? ""}`).join(","))
    .digest("base64");
  return Buffer.from(JSON.stringify(data)).toString("base64");
}

function signedBusResponse(overrides = {}) {
  const data = {
    transaction_code: "ES-BUS-REF-1",
    status: "COMPLETE",
    total_amount: String(busState.amount),
    transaction_uuid: busState.transactionReference,
    product_code: TEST_PRODUCT_CODE,
    signed_field_names: "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names",
    ...overrides,
  };
  data.signature = createHmac("sha256", TEST_SECRET)
    .update(data.signed_field_names.split(",").map((name) => `${name}=${data[name] ?? ""}`).join(","))
    .digest("base64");
  return Buffer.from(JSON.stringify(data)).toString("base64");
}

let gatewayCalls = [];

beforeEach(() => {
  resetState();
  resetBusState();
  resetTaxiState();
  gatewayCalls = [];
  process.env.ESEWA_PRODUCT_CODE = TEST_PRODUCT_CODE;
  process.env.ESEWA_SECRET_KEY = TEST_SECRET;
  process.env.KHALTI_SECRET_KEY = "tripzo-khalti-integration-test-secret";
  globalThis.fetch = async (url) => {
    gatewayCalls.push(String(url));
    const parsed = new URL(String(url));
    return new Response(JSON.stringify({
      product_code: parsed.searchParams.get("product_code"),
      total_amount: parsed.searchParams.get("total_amount"),
      transaction_uuid: parsed.searchParams.get("transaction_uuid"),
      status: "COMPLETE",
      ref_id: "ES-REF-007",
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalProductCode === undefined) delete process.env.ESEWA_PRODUCT_CODE;
  else process.env.ESEWA_PRODUCT_CODE = originalProductCode;
  if (originalSecretKey === undefined) delete process.env.ESEWA_SECRET_KEY;
  else process.env.ESEWA_SECRET_KEY = originalSecretKey;
  if (originalKhaltiSecret === undefined) delete process.env.KHALTI_SECRET_KEY;
  else process.env.KHALTI_SECRET_KEY = originalKhaltiSecret;
});

test("flight eSewa start signs the booking amount and verified success confirms it exactly once", async () => {
  const started = await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  assert.equal(started.method, "form");
  assert.equal(started.action, "https://rc-epay.esewa.com.np/api/epay/main/v2/form");
  assert.equal(started.fields.product_code, TEST_PRODUCT_CODE);
  assert.equal(started.fields.amount, "120.5");
  assert.equal(started.fields.total_amount, "120.5");
  assert.equal(started.fields.transaction_uuid, state.transactionReference);
  assert.equal(state.paymentStatus, "PENDING");
  assert.equal(state.bookingStatus, "PENDING_PAYMENT");

  const result = await verifyPayment(flightAdapter, state.reference, { provider: "esewa", data: signedResponse() });
  assert.equal(result.outcome, "paid");
  assert.equal(result.booking.status, "CONFIRMED");
  assert.equal(result.booking.paymentStatus, "SUCCESS");
  assert.equal(gatewayCalls.length, 1);
  const statusUrl = new URL(gatewayCalls[0]);
  assert.equal(statusUrl.searchParams.get("product_code"), TEST_PRODUCT_CODE);
  assert.equal(statusUrl.searchParams.get("total_amount"), "120.5");
  assert.equal(statusUrl.searchParams.get("transaction_uuid"), state.transactionReference);

  const duplicate = await verifyPayment(flightAdapter, state.reference, { provider: "esewa" });
  assert.equal(duplicate.outcome, "paid");
  assert.equal(gatewayCalls.length, 1);
  assert.equal(state.settleCalls, 1);
});

test("flight eSewa rejects forged, mismatched amount, product code, and unsigned callback details", async () => {
  await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  await assert.rejects(
    verifyPayment(flightAdapter, state.reference, { provider: "esewa", data: signedResponse({}, "wrong-secret") }),
    { status: 400, message: /signature is invalid/i },
  );
  await assert.rejects(
    verifyPayment(flightAdapter, state.reference, { provider: "esewa", data: signedResponse({ total_amount: "120.49" }) }),
    { status: 409, message: /different payment attempt or amount/i },
  );
  await assert.rejects(
    verifyPayment(flightAdapter, state.reference, { provider: "esewa", data: signedResponse({ product_code: "OTHER" }) }),
    { status: 409, message: /different product code/i },
  );
  const unsigned = signedResponse({ signed_field_names: "transaction_code,status" });
  await assert.rejects(
    verifyPayment(flightAdapter, state.reference, { provider: "esewa", data: unsigned }),
    { status: 400, message: /missing signed payment details/i },
  );
  assert.equal(gatewayCalls.length, 0);
  assert.equal(state.settleCalls, 0);
  assert.equal(state.bookingStatus, "PENDING_PAYMENT");
});

test("eSewa status identity must match even when payment is pending or failed", async () => {
  await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  globalThis.fetch = async () => new Response(JSON.stringify({
    product_code: "OTHER",
    total_amount: String(state.amount),
    transaction_uuid: state.transactionReference,
    status: "COMPLETE",
  }), { status: 200, headers: { "content-type": "application/json" } });
  await assert.rejects(verifyPayment(flightAdapter, state.reference, { provider: "esewa" }), { status: 409, message: /different payment/i });
  assert.equal(state.settleCalls, 0);
});

test("pending and failed eSewa statuses never confirm a flight booking", async () => {
  await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  const statusResponse = (status) => new Response(JSON.stringify({
    product_code: TEST_PRODUCT_CODE,
    total_amount: String(state.amount),
    transaction_uuid: state.transactionReference,
    status,
  }), { status: 200, headers: { "content-type": "application/json" } });

  globalThis.fetch = async () => statusResponse("PENDING");
  const pending = await verifyPayment(flightAdapter, state.reference, { provider: "esewa" });
  assert.equal(pending.outcome, "pending");
  assert.equal(state.paymentStatus, "PENDING");
  assert.equal(state.bookingStatus, "PENDING_PAYMENT");

  globalThis.fetch = async () => statusResponse("NOT_FOUND");
  const failed = await verifyPayment(flightAdapter, state.reference, { provider: "esewa" });
  assert.equal(failed.outcome, "failed");
  assert.equal(state.paymentStatus, "FAILED");
  assert.equal(state.bookingStatus, "PENDING_PAYMENT");
});

test("cancelled and failed eSewa attempts stay unconfirmed and a retry creates a new pending attempt", async () => {
  await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  const firstReference = state.transactionReference;
  globalThis.fetch = async () => new Response(JSON.stringify({
    product_code: TEST_PRODUCT_CODE,
    total_amount: String(state.amount),
    transaction_uuid: firstReference,
    status: "PENDING",
  }), { status: 200, headers: { "content-type": "application/json" } });
  const cancelled = await verifyPayment(flightAdapter, state.reference, { provider: "esewa", cancelled: true });
  assert.equal(cancelled.outcome, "failed");
  assert.equal(state.paymentStatus, "FAILED");
  assert.equal(state.bookingStatus, "PENDING_PAYMENT");

  const retry = await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  assert.equal(retry.method, "form");
  assert.notEqual(state.transactionReference, firstReference);
  assert.equal(state.paymentStatus, "PENDING");
  assert.equal(state.bookingStatus, "PENDING_PAYMENT");
});

test("signed callback parser verifies eSewa product code, amount, transaction UUID and signature", async () => {
  await startPayment(flightAdapter, state.reference, "esewa", "http://localhost:3000");
  assert.deepEqual(readEsewaResponse(signedResponse()), {
    transactionUuid: state.transactionReference,
    totalAmount: "120.5",
    productCode: TEST_PRODUCT_CODE,
  });
});

test("bus eSewa checkout verifies amount and confirms the booking once; failed attempts release seat holds", async () => {
  const started = await startPayment(busAdapter, busState.reference, "esewa", "http://localhost:3000");
  assert.equal(started.method, "form");
  assert.equal(started.fields.amount, "3000");
  assert.equal(started.fields.product_code, TEST_PRODUCT_CODE);
  assert.equal(busState.status, "PENDING");
  assert.equal(busState.ledgerStatus, "PENDING");
  assert.equal(busState.seatChecks, 1);

  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    return new Response(JSON.stringify({
      product_code: parsed.searchParams.get("product_code"), total_amount: parsed.searchParams.get("total_amount"),
      transaction_uuid: parsed.searchParams.get("transaction_uuid"), status: "COMPLETE", ref_id: "ES-BUS-REF-1",
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const paid = await verifyPayment(busAdapter, busState.reference, { provider: "esewa", data: signedBusResponse() });
  assert.equal(paid.outcome, "paid");
  assert.equal(paid.booking.status, "CONFIRMED");
  assert.equal(paid.booking.paymentStatus, "PAID");
  assert.equal(busState.ledgerStatus, "SUCCESS");

  const duplicate = await verifyPayment(busAdapter, busState.reference, { provider: "esewa" });
  assert.equal(duplicate.outcome, "paid");
  assert.equal(busState.status, "CONFIRMED");

  resetBusState();
  await startPayment(busAdapter, busState.reference, "esewa", "http://localhost:3000");
  globalThis.fetch = async () => new Response(JSON.stringify({
    product_code: TEST_PRODUCT_CODE, total_amount: String(busState.amount), transaction_uuid: busState.transactionReference, status: "NOT_FOUND",
  }), { status: 200, headers: { "content-type": "application/json" } });
  const failed = await verifyPayment(busAdapter, busState.reference, { provider: "esewa" });
  assert.equal(failed.outcome, "failed");
  assert.equal(busState.status, "PENDING");
  assert.equal(busState.ledgerStatus, "FAILED");

  const retry = await startPayment(busAdapter, busState.reference, "esewa", "http://localhost:3000");
  assert.equal(retry.method, "form");
  globalThis.fetch = async () => new Response(JSON.stringify({
    product_code: TEST_PRODUCT_CODE, total_amount: String(busState.amount), transaction_uuid: busState.transactionReference, status: "PENDING",
  }), { status: 200, headers: { "content-type": "application/json" } });
  const cancelled = await verifyPayment(busAdapter, busState.reference, { provider: "esewa", cancelled: true });
  assert.equal(cancelled.outcome, "failed");
  assert.equal(busState.status, "PENDING");
  assert.equal(busState.ledgerStatus, "FAILED");
});

test("taxi eSewa checkout signs the fare, returns to the taxi booking and verifies payment before marking it paid", async () => {
  const started = await startPayment(taxiAdapter, taxiState.reference, "esewa", "http://localhost:3000");
  assert.equal(started.method, "form");
  assert.equal(started.fields.amount, "1200");
  assert.equal(started.fields.total_amount, "1200");
  assert.equal(started.fields.success_url, `http://localhost:3000/taxi/booking/${taxiState.reference}`);
  assert.equal(taxiState.bookingPaymentStatus, "PENDING");
  assert.equal(taxiState.ledgerStatus, "PENDING");

  const paid = await verifyPayment(taxiAdapter, taxiState.reference, { provider: "esewa" });
  assert.equal(paid.outcome, "paid");
  assert.equal(paid.booking.status, "REQUESTED");
  assert.equal(paid.booking.paymentStatus, "PAID");
  assert.equal(taxiState.ledgerStatus, "SUCCESS");

  const callsAfterVerifiedPayment = gatewayCalls.length;
  const duplicate = await verifyPayment(taxiAdapter, taxiState.reference, { provider: "esewa" });
  assert.equal(duplicate.outcome, "paid");
  assert.equal(gatewayCalls.length, callsAfterVerifiedPayment);
  assert.equal(taxiState.settleCalls, 1);
});

test("taxi Khalti checkout returns to its booking and verifies the matching pidx and NPR amount", async () => {
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/epayment/initiate/")) {
      return new Response(JSON.stringify({ pidx: "fixture-khalti-pidx", payment_url: "https://pay.khalti.com/fixture" }), {
        status: 200, headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({
      pidx: "fixture-khalti-pidx", total_amount: 120000, status: "Completed", transaction_id: "KHL-REF-1",
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  const started = await startPayment(taxiAdapter, taxiState.reference, "khalti", "http://localhost:3000");
  assert.equal(started.method, "redirect");
  assert.equal(started.url, "https://pay.khalti.com/fixture");
  assert.equal(taxiState.provider, "khalti");
  assert.equal(taxiState.transactionReference, "fixture-khalti-pidx");

  const paid = await verifyPayment(taxiAdapter, taxiState.reference, { provider: "khalti", pidx: "fixture-khalti-pidx" });
  assert.equal(paid.outcome, "paid");
  assert.equal(paid.booking.paymentStatus, "PAID");
  assert.equal(taxiState.ledgerStatus, "SUCCESS");
  assert.equal(taxiState.settleCalls, 1);
});
