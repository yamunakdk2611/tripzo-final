import Flight, { CABIN_CLASSES } from "../models/Flight.js";
import Settings from "../models/Settings.js";
import HttpError from "../utils/HttpError.js";
import { isIsoDate, todayInNepal } from "../../../lib/format.js";

const MAX_SEATED = 9;
const RETRYABLE_DATABASE_READ_ERRORS = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "PROTOCOL_CONNECTION_LOST"]);

export async function retryFlightRead(read) {
  try {
    return await read();
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    if (!RETRYABLE_DATABASE_READ_ERRORS.has(code)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 150));
    return read();
  }
}

function seatsNeeded(value) {
  if (value === undefined || value === "") return 1;
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 1 || count > MAX_SEATED) {
    throw new HttpError(400, `Choose from 1 to ${MAX_SEATED} seated passengers.`);
  }
  return count;
}

function routeQuery(query) {
  const from = String(query.from || "").trim().toUpperCase();
  const to = String(query.to || "").trim().toUpperCase();
  const date = String(query.date || "").trim();
  const requestedTime = String(query.departureTime || "").trim();
  const departureTime = requestedTime.toLowerCase() === "any" || !requestedTime ? null : requestedTime;
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new HttpError(400, "Valid departure and destination airport codes are required.");
  if (from === to) throw new HttpError(400, "Departure and destination must be different.");
  if (!isIsoDate(date)) throw new HttpError(400, "A valid departure date is required (YYYY-MM-DD).");
  if (date < todayInNepal()) throw new HttpError(400, "Departure date must be today or in the future.");
  if (departureTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(departureTime)) {
    throw new HttpError(400, "Enter a valid departure time (HH:MM) or choose Any Time.");
  }
  return { from, to, date, departureTime, seatsNeeded: seatsNeeded(query.seatsNeeded) };
}

function cabin(value) {
  if (value === undefined || value === "" || value === "any") return null;
  if (!CABIN_CLASSES.includes(value)) throw new HttpError(400, "Choose a valid cabin class.");
  return value;
}

/** Every flight scheduled on the route and date, each with the fares Tripzo has for it (bookable or not). */
export async function searchFlights(req, res, next) {
  try {
    const flights = await retryFlightRead(() => Flight.search({ ...routeQuery(req.query), cabinClass: cabin(req.query.cabinClass) }));
    res.json({ success: true, count: flights.length, data: flights });
  } catch (error) {
    next(error);
  }
}

/** Airport pairs that have a bookable published fare, respecting recurrence and fare dates when a date is selected. */
export async function flightRoutes(req, res, next) {
  try {
    const value = String(req.query.date || "").trim();
    const date = value || null;
    if (date && (!isIsoDate(date) || date < todayInNepal())) throw new HttpError(400, "Choose today or a later travel date.");
    const routes = await retryFlightRead(() => Flight.routes(date));
    res.json({ success: true, count: routes.length, data: routes });
  } catch (error) {
    next(error);
  }
}

function legQuery(prefix, query) {
  const flightId = String(query[`${prefix}FlightId`] || "");
  const fareId = String(query[`${prefix}FareId`] || "");
  const date = String(query[`${prefix}Date`] || "");
  if (!/^\d{1,20}$/.test(flightId) || !/^\d{1,20}$/.test(fareId) || !isIsoDate(date) || date < todayInNepal()) return null;
  return { flightId, fareId, date };
}

/** Everything the checkout needs for the chosen flight(s): current fare, seat map, extras and fee rates. */
export async function flightCheckout(req, res, next) {
  try {
    const outboundQuery = legQuery("out", req.query);
    if (!outboundQuery) throw new HttpError(400, "Choose a flight to book.");
    const count = seatsNeeded(req.query.seatsNeeded);
    const returnQuery = req.query.retFlightId ? legQuery("ret", req.query) : null;
    if (req.query.retFlightId && !returnQuery) throw new HttpError(400, "The return flight details are invalid.");

    const [outbound, inbound, addons, pricing] = await retryFlightRead(() => Promise.all([
      Flight.offer({ ...outboundQuery, seatsNeeded: count }),
      returnQuery ? Flight.offer({ ...returnQuery, seatsNeeded: count }) : null,
      Flight.addons(),
      Settings.servicePricing("flight"),
    ]));
    if (!outbound) throw new HttpError(404, "This flight or its fare is no longer available for the chosen date.");
    if (returnQuery && !inbound) throw new HttpError(404, "The return flight or its fare is no longer available.");
    for (const leg of [outbound, inbound].filter(Boolean)) {
      if (!leg.fare.bookable) throw new HttpError(409, `The ${leg.flightNumber} fare is an unverified estimate and can’t be booked.`);
    }
    if (inbound && inbound.cabinClass !== outbound.cabinClass) throw new HttpError(400, "Choose both fares in the same cabin.");

    res.json({
      success: true,
      data: { outbound, inbound, addons: addons.filter((addon) => addon.currency === outbound.currency), pricing },
    });
  } catch (error) {
    next(error);
  }
}
