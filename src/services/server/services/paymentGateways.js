import { createHmac, timingSafeEqual } from "node:crypto";
import HttpError from "../utils/HttpError.js";

// Sandbox endpoints only: Tripzo is a booking simulation and must never move real money.
const ESEWA_FORM_URL = "https://rc-epay.esewa.com.np/api/epay/main/v2/form";
const ESEWA_STATUS_URL = "https://rc.esewa.com.np/api/epay/transaction/status/";
const KHALTI_API_URL = "https://dev.khalti.com/api/v2/";
const KHALTI_MIN_PAISA = 1000;
const GATEWAY_TIMEOUT_MS = 15000;

const esewaConfig = () => {
  const productCode = String(process.env.ESEWA_PRODUCT_CODE || "").trim();
  const secretKey = String(process.env.ESEWA_SECRET_KEY || "");
  return productCode && secretKey ? { productCode, secretKey } : null;
};

const khaltiSecret = () => String(process.env.KHALTI_SECRET_KEY || "").trim() || null;

export const PROVIDERS = ["esewa", "khalti"];

export function availableGateways() {
  return { esewa: Boolean(esewaConfig()), khalti: Boolean(khaltiSecret()) };
}

function requireEsewa() {
  const config = esewaConfig();
  if (!config) throw new HttpError(503, "eSewa payments are not configured on this server.");
  return config;
}

function requireKhalti() {
  const secret = khaltiSecret();
  if (!secret) throw new HttpError(503, "Khalti payments are not configured on this server.");
  return secret;
}

/** eSewa signs and echoes the amount as text, so it must be the same string every time. */
export const esewaAmount = (amount) => String(Number(Number(amount).toFixed(2)));

const sign = (secretKey, message) => createHmac("sha256", secretKey).update(message).digest("base64");

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

async function callGateway(name, url, init) {
  let response;
  try {
    response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS) });
  } catch {
    throw new HttpError(502, `Could not reach ${name}. Please try again.`);
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

export function esewaForm({ transactionUuid, amount, successUrl, failureUrl }) {
  const { productCode, secretKey } = requireEsewa();
  const totalAmount = esewaAmount(amount);
  const fields = {
    amount: totalAmount,
    tax_amount: "0",
    product_service_charge: "0",
    product_delivery_charge: "0",
    total_amount: totalAmount,
    transaction_uuid: transactionUuid,
    product_code: productCode,
    success_url: successUrl,
    failure_url: failureUrl,
    signed_field_names: "total_amount,transaction_uuid,product_code",
  };
  fields.signature = sign(
    secretKey,
    `total_amount=${totalAmount},transaction_uuid=${transactionUuid},product_code=${productCode}`,
  );
  return { action: ESEWA_FORM_URL, fields };
}

/** Decodes the `data` eSewa appends to success_url and checks its signature. */
export function readEsewaResponse(encoded) {
  const { productCode, secretKey } = requireEsewa();
  let data;
  try {
    data = JSON.parse(Buffer.from(String(encoded), "base64").toString("utf8"));
  } catch {
    throw new HttpError(400, "The eSewa response could not be read.");
  }
  const names = String(data?.signed_field_names || "").split(",").filter(Boolean);
  if (!names.length || !data.signature) throw new HttpError(400, "The eSewa response is not signed.");
  if (["total_amount", "transaction_uuid", "product_code"].some((name) => !names.includes(name))) {
    throw new HttpError(400, "The eSewa response is missing signed payment details.");
  }
  const expected = sign(secretKey, names.map((name) => `${name}=${data[name] ?? ""}`).join(","));
  if (!safeEqual(expected, data.signature)) throw new HttpError(400, "The eSewa response signature is invalid.");
  const totalAmount = Number(data.total_amount);
  if (!String(data.transaction_uuid || "") || !Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new HttpError(400, "The eSewa response contains invalid payment details.");
  }
  if (String(data.product_code || "") !== productCode) {
    throw new HttpError(409, "The eSewa response belongs to a different product code.");
  }
  return { transactionUuid: String(data.transaction_uuid), totalAmount: esewaAmount(totalAmount), productCode };
}

/** Returns `paid`, `pending` or `failed` using eSewa's status API, which is the source of truth. */
export async function esewaStatus({ transactionUuid, amount }) {
  const { productCode } = requireEsewa();
  const totalAmount = esewaAmount(amount);
  const query = new URLSearchParams({ product_code: productCode, total_amount: totalAmount, transaction_uuid: transactionUuid });
  const { status, body } = await callGateway("eSewa", `${ESEWA_STATUS_URL}?${query}`, { headers: { Accept: "application/json" } });
  if (status !== 200 || !body?.status) throw new HttpError(502, "eSewa did not return a payment status. Please try again.");

  if (
    body.product_code !== productCode ||
    body.transaction_uuid !== transactionUuid ||
    !Number.isFinite(Number(body.total_amount)) ||
    Number(body.total_amount) !== Number(totalAmount)
  ) {
    throw new HttpError(409, "eSewa reported a different payment than this booking expects.");
  }
  if (body.status === "COMPLETE") {
    return { outcome: "paid", gatewayReference: String(body.ref_id || transactionUuid).slice(0, 64), gatewayStatus: body.status };
  }
  if (body.status === "PENDING" || body.status === "AMBIGUOUS") return { outcome: "pending", gatewayStatus: body.status };
  return { outcome: "failed", gatewayStatus: body.status };
}

export async function khaltiInitiate({ reference, amount, returnUrl, websiteUrl, name = "Tripzo demo booking" }) {
  const secret = requireKhalti();
  const paisa = Math.round(Number(amount) * 100);
  if (!Number.isInteger(paisa) || paisa < KHALTI_MIN_PAISA) {
    throw new HttpError(409, "Khalti needs a payment of at least NPR 10.");
  }
  const { status, body } = await callGateway("Khalti", `${KHALTI_API_URL}epayment/initiate/`, {
    method: "POST",
    headers: { Authorization: `Key ${secret}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      return_url: returnUrl,
      website_url: websiteUrl,
      amount: paisa,
      purchase_order_id: reference,
      purchase_order_name: `${name} ${reference}`.slice(0, 100),
    }),
  });
  if (status === 401) throw new HttpError(503, "Khalti rejected the server's key. Check KHALTI_SECRET_KEY.");
  if (status !== 200 || !body?.pidx || !body?.payment_url) {
    throw new HttpError(502, "Khalti could not start the payment. Please try again.");
  }
  return { pidx: String(body.pidx), paymentUrl: String(body.payment_url) };
}

/** Returns `paid`, `pending` or `failed` using Khalti's lookup API. */
export async function khaltiStatus({ pidx, amount }) {
  const secret = requireKhalti();
  const { status, body } = await callGateway("Khalti", `${KHALTI_API_URL}epayment/lookup/`, {
    method: "POST",
    headers: { Authorization: `Key ${secret}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ pidx }),
  });
  if (status === 401) throw new HttpError(503, "Khalti rejected the server's key. Check KHALTI_SECRET_KEY.");
  const gatewayStatus = String(body?.status || "");
  if (!gatewayStatus) throw new HttpError(502, "Khalti did not return a payment status. Please try again.");

  if (status === 200 && gatewayStatus === "Completed") {
    if (body.pidx !== pidx || Number(body.total_amount) !== Math.round(Number(amount) * 100)) {
      throw new HttpError(409, "Khalti reported a different payment than this booking expects.");
    }
    return { outcome: "paid", gatewayReference: String(body.transaction_id || pidx).slice(0, 64), gatewayStatus };
  }
  if (gatewayStatus === "Pending" || gatewayStatus === "Initiated") return { outcome: "pending", gatewayStatus };
  return { outcome: "failed", gatewayStatus };
}
