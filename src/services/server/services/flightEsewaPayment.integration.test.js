import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test, { afterEach, beforeEach, mock } from "node:test";

const TEST_PRODUCT_CODE = "EPAYTEST";
const TEST_SECRET = "tripzo-esewa-integration-test-secret";
const originalFetch = globalThis.fetch;
const originalProductCode = process.env.ESEWA_PRODUCT_CODE;
const originalSecretKey = process.env.ESEWA_SECRET_KEY;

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

mock.module("../db.js", { defaultExport: { execute: async () => [[]], getConnection: async () => { throw new Error("Unexpected database access in isolated eSewa test."); } } });
mock.module("../models/Booking.js", { defaultExport: Booking });
mock.module("../models/BusBooking.js", { defaultExport: {} });
mock.module("../models/HotelReservation.js", { defaultExport: {} });
mock.module("../models/Notification.js", { defaultExport: {} });
mock.module("../models/PaymentTransaction.js", { defaultExport: {}, namedExports: { newTransactionReference: () => "TXN-0123456789ABCDEF" } });
mock.module("../models/TaxiBooking.js", { defaultExport: {} });
mock.module("./refunds.js", { namedExports: { refundLatePayment: async () => {} } });
mock.module("./taxiDispatch.js", { namedExports: { afterRidePaid: async () => {} } });

const [{ checkoutAdapter, startPayment, verifyPayment }, { readEsewaResponse }] = await Promise.all([
  import("./checkout.js?flight-esewa-integration"),
  import("./paymentGateways.js?flight-esewa-integration"),
]);
const flightAdapter = checkoutAdapter("flight");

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

let gatewayCalls = [];

beforeEach(() => {
  resetState();
  gatewayCalls = [];
  process.env.ESEWA_PRODUCT_CODE = TEST_PRODUCT_CODE;
  process.env.ESEWA_SECRET_KEY = TEST_SECRET;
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
