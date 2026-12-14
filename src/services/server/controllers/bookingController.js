import { createHash } from "node:crypto";
import Booking from "../models/Booking.js";
import { CABIN_CLASSES } from "../models/Flight.js";
import HttpError from "../utils/HttpError.js";
import { availableGateways } from "../services/paymentGateways.js";
import { checkoutAdapter, checkoutReference, demoPayment, startPayment, verifyPayment } from "../services/checkout.js";
import { isIsoDate, todayInNepal } from "../../../lib/format.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_SEATED = 9;
// Letters from any script (Nepali names included), spaces, apostrophes, dots and hyphens.
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

/** Age on the travel date decides the passenger type: infants are under 2, children 2–11. */
function ageOn(dateOfBirth, travelDate) {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = travelDate.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

function validateLeg(value, label) {
  const flightId = String(value?.flightId || "");
  const fareId = String(value?.fareId || "");
  const date = String(value?.date || "");
  const from = String(value?.from || "").toUpperCase();
  const to = String(value?.to || "").toUpperCase();
  if (!/^\d{1,20}$/.test(flightId) || !/^\d{1,20}$/.test(fareId)) throw new HttpError(400, `Choose a valid ${label} flight.`);
  if (!isIsoDate(date) || date < todayInNepal()) throw new HttpError(400, `The ${label} date must be today or later.`);
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to) throw new HttpError(400, "Select two different valid airports.");
  return { flightId, fareId, date, from, to };
}

function validatePassengers(list, travelDate, hasReturn) {
  if (!Array.isArray(list) || !list.length) throw new HttpError(400, "Add at least one passenger.");
  const passengers = list.map((item, index) => {
    const label = `Passenger ${index + 1}`;
    const type = String(item?.type || "ADULT").toUpperCase();
    const firstName = String(item?.firstName || "").trim().replace(/\s+/g, " ");
    const lastName = String(item?.lastName || "").trim().replace(/\s+/g, " ");
    const dateOfBirth = String(item?.dateOfBirth || "");
    const gender = String(item?.gender || "");
    const nationality = String(item?.nationality || "").trim().replace(/\s+/g, " ");
    const documentType = item?.documentType ? String(item.documentType) : null;
    const documentNumber = String(item?.documentNumber || "").trim() || null;
    const documentCountry = String(item?.documentCountry || "").trim().replace(/\s+/g, " ") || null;
    const documentExpiry = item?.documentExpiry ? String(item.documentExpiry) : null;
    const seat = item?.seat ? String(item.seat).toUpperCase() : null;
    const returnSeat = hasReturn && item?.returnSeat ? String(item.returnSeat).toUpperCase() : null;
    const addonIds = Array.isArray(item?.addonIds) ? [...new Set(item.addonIds.map(Number))] : [];

    if (!["ADULT", "CHILD", "INFANT"].includes(type)) throw new HttpError(400, `${label}: choose a passenger type.`);
    if (firstName.length < 1 || firstName.length > 90 || lastName.length < 1 || lastName.length > 90) {
      throw new HttpError(400, `${label}: enter the first and last name as on the ID.`);
    }
    if (!NAME.test(firstName) || !NAME.test(lastName)) {
      throw new HttpError(400, `${label}: names can use letters, spaces, apostrophes, dots and hyphens only.`);
    }
    if (nationality.length < 2 || nationality.length > 80 || !NAME.test(nationality)) throw new HttpError(400, `${label}: enter a nationality.`);
    if (documentCountry && (documentCountry.length < 2 || documentCountry.length > 80 || !NAME.test(documentCountry))) {
      throw new HttpError(400, `${label}: enter a valid issuing country.`);
    }
    if (documentExpiry && !isIsoDate(documentExpiry)) throw new HttpError(400, `${label}: enter a valid document expiry date.`);
    if ((documentCountry || documentExpiry) && documentType !== "passport") {
      throw new HttpError(400, `${label}: issuing country and expiry apply to passports only.`);
    }
    if (!isIsoDate(dateOfBirth) || dateOfBirth > todayInNepal()) throw new HttpError(400, `${label}: enter a valid date of birth.`);
    const age = ageOn(dateOfBirth, travelDate);
    if (type === "ADULT" && age < 12) throw new HttpError(400, `${label}: adults must be 12 or older on the travel date.`);
    if (type === "CHILD" && (age < 2 || age > 11)) throw new HttpError(400, `${label}: children must be 2–11 on the travel date.`);
    if (type === "INFANT" && age > 1) throw new HttpError(400, `${label}: infants must be under 2 on the travel date.`);
    if (!["male", "female", "other"].includes(gender)) throw new HttpError(400, `${label}: choose a gender.`);
    if (documentType && !["passport", "citizenship", "national_id", "other"].includes(documentType)) {
      throw new HttpError(400, `${label}: choose a valid ID type.`);
    }
    if (type === "ADULT" && (!documentType || !documentNumber)) throw new HttpError(400, `${label}: adults need an ID or passport number.`);
    if (documentNumber && (documentNumber.length < 5 || documentNumber.length > 40)) {
      throw new HttpError(400, `${label}: the ID number must be 5–40 characters.`);
    }
    if (type === "INFANT" && (seat || returnSeat)) throw new HttpError(400, `${label}: infants sit on an adult’s lap and don’t get a seat.`);
    if ([seat, returnSeat].some((value) => value && !/^\d{1,2}[A-K]$/.test(value))) throw new HttpError(400, `${label}: choose a valid seat.`);
    if (addonIds.some((id) => !Number.isSafeInteger(id) || id < 1) || addonIds.length > 10) throw new HttpError(400, `${label}: invalid extras.`);

    if (documentNumber && !/^[A-Za-z0-9 /-]+$/.test(documentNumber)) throw new HttpError(400, `${label}: the ID number can use letters, digits, spaces, / and - only.`);

    return {
      type, firstName, lastName, dateOfBirth, gender, nationality, documentType,
      documentNumber: documentNumber ? documentNumber.toUpperCase() : null, documentCountry, documentExpiry, seat, returnSeat, addonIds,
    };
  });

  const adults = passengers.filter((passenger) => passenger.type === "ADULT").length;
  const infants = passengers.filter((passenger) => passenger.type === "INFANT").length;
  if (!adults) throw new HttpError(400, "Every booking needs at least one adult.");
  if (infants > adults) throw new HttpError(400, "Each infant must travel with their own adult.");
  if (passengers.length - infants > MAX_SEATED) throw new HttpError(400, `Book up to ${MAX_SEATED} seated passengers at a time.`);
  return passengers;
}

export async function createBooking(req, res, next) {
  try {
    const idempotencyKey = String(req.get("Idempotency-Key") || "").trim();
    if (!UUID.test(idempotencyKey)) throw new HttpError(400, "A valid Idempotency-Key header is required.");
    const body = req.body || {};
    if (body.source !== undefined && body.source !== "database") throw new HttpError(400, "Select a flight from Tripzo’s database.");

    const tripType = body.tripType === "round_trip" ? "round_trip" : "one_way";
    const cabinClass = CABIN_CLASSES.includes(body.cabinClass) ? body.cabinClass : "economy";
    const outbound = validateLeg(body.outbound, "outbound");
    const inbound = tripType === "round_trip" ? validateLeg(body.inbound, "return") : null;
    if (inbound && (inbound.from !== outbound.to || inbound.to !== outbound.from)) throw new HttpError(400, "The return flight must fly the route back.");
    if (inbound && inbound.date < outbound.date) throw new HttpError(400, "The return date can’t be before departure.");

    const passengers = validatePassengers(body.passengers, outbound.date, Boolean(inbound));
    const contact = {
      email: String(body.contact?.email || "").trim().toLowerCase(),
      phone: String(body.contact?.phone || "").trim(),
    };
    if (contact.email.length > 254 || !EMAIL.test(contact.email)) throw new HttpError(400, "Enter a valid contact email.");
    if (!PHONE.test(contact.phone)) throw new HttpError(400, "Enter a valid contact phone number.");

    const requestHash = createHash("sha256")
      .update(JSON.stringify({ tripType, cabinClass, outbound, inbound, passengers, contact }))
      .digest("hex");

    const booking = await Booking.create({
      tripType,
      cabinClass,
      outbound,
      inbound,
      passengers,
      contact,
      addonIds: passengers.flatMap((passenger) => passenger.addonIds),
      idempotencyKey,
      requestHash,
      userId: req.customer.id,
    });
    res.status(booking.duplicate ? 200 : 201).json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
}

/** Flight bookings belong to the signed-in customer who made them; anyone else gets a plain "not found". */
async function ownReference(req) {
  const adapter = checkoutAdapter("flight");
  let reference;
  try {
    reference = checkoutReference(adapter, req.params.reference);
  } catch {
    throw new HttpError(404, "Flight booking not found.");
  }
  const owner = await Booking.ownerId(reference);
  if (owner === undefined || owner === null || owner !== req.customer?.id) throw new HttpError(404, "Flight booking not found.");
  return { adapter, reference };
}

export async function getBooking(req, res, next) {
  try {
    const { reference } = await ownReference(req);
    const booking = await Booking.getByReference(reference);
    if (!booking) throw new HttpError(404, "Flight booking not found.");
    res.json({ success: true, data: booking });
  } catch (error) {
    next(error);
  }
}

export async function paymentMethods(_req, res, next) {
  try {
    // The built-in simulated payment is always available; eSewa and Khalti only when their sandbox keys are set.
    res.json({ success: true, data: { simulated: true, ...availableGateways(), currency: "NPR" } });
  } catch (error) {
    next(error);
  }
}

/* The original flight-only payment routes stay available, owner-only, and use the shared checkout. */
const flight = ownReference;

export async function simulateDemoPayment(req, res, next) {
  try {
    const { adapter, reference } = await flight(req);
    res.json({ success: true, data: await demoPayment(adapter, reference) });
  } catch (error) {
    next(error);
  }
}

export async function startGatewayPayment(req, res, next) {
  try {
    const { adapter, reference } = await flight(req);
    res.status(201).json({ success: true, data: await startPayment(adapter, reference, req.body?.provider, req.origin) });
  } catch (error) {
    next(error);
  }
}

export async function verifyGatewayPayment(req, res, next) {
  try {
    const { adapter, reference } = await flight(req);
    res.json({ success: true, data: await verifyPayment(adapter, reference, req.body || {}) });
  } catch (error) {
    next(error);
  }
}
