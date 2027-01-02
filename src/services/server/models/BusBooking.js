import { createHash, randomBytes } from "node:crypto";
import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Settings from "./Settings.js";
import { isIsoDate, nowTimeInNepal, todayInNepal } from "../../../lib/format.js";
import { priceTotals } from "../../../lib/pricing.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LETTERS = "ABCDEF";
const MAX_SEATS_PER_BOOKING = 10;
const CATEGORIES = ["bus", "jeep"];
const minuteOfDay = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/** Unpaid bookings hold their seats this long; after that the seats are offered again. */
export const HOLD_MINUTES = 30;
const holdsSeats = (alias) =>
  `(${alias}.status IN ('CONFIRMED','COMPLETED') OR (${alias}.status = 'PENDING' AND ${alias}.payment_status = 'PENDING'
    AND ${alias}.created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE
    AND NOT EXISTS (SELECT 1 FROM service_payments hold_payment WHERE hold_payment.booking_type = 'bus'
      AND hold_payment.booking_id = ${alias}.id AND hold_payment.payment_status IN ('FAILED','CANCELLED'))))`;

const nepalNow = () => `${todayInNepal()} ${nowTimeInNepal()}:00`;
const parseDays = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try { const days = JSON.parse(value); return Array.isArray(days) ? days : []; } catch { return []; }
  }
  return [];
};

const occurrenceSql = `(
  DATE(s.departure_at) <= ?
  AND (s.effective_until IS NULL OR s.effective_until >= ?)
  AND (s.operating_days IS NULL OR JSON_LENGTH(s.operating_days) = 0
       OR JSON_CONTAINS(s.operating_days, JSON_QUOTE(DAYNAME(?))))
)`;

function dateAtTime(date, template) {
  return `${date} ${String(template).slice(11, 16)}`;
}

function arrivalForDate(departureAt, durationMinutes) {
  const instant = new Date(`${departureAt.replace(" ", "T")}:00Z`);
  instant.setUTCMinutes(instant.getUTCMinutes() + Number(durationMinutes));
  return `${instant.toISOString().slice(0, 10)} ${instant.toISOString().slice(11, 16)}`;
}

function runsOnDate(row, date) {
  const days = parseDays(row.operatingDays);
  if (date < String(row.departureAt).slice(0, 10) || (row.effectiveUntil && date > String(row.effectiveUntil).slice(0, 10))) return false;
  if (!days.length) return true;
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return days.includes(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday]);
}

/** Rows of seat labels: "3A" is row 3, first seat from the left. The optional back row spans the bus. */
export function seatLayout({ seatRows, seatsLeft, seatsRight, backRowSeats }) {
  const rows = [];
  for (let row = 1; row <= seatRows; row += 1) {
    rows.push({
      row,
      left: [...LETTERS.slice(0, seatsLeft)].map((letter) => `${row}${letter}`),
      right: [...LETTERS.slice(seatsLeft, seatsLeft + seatsRight)].map((letter) => `${row}${letter}`),
    });
  }
  if (backRowSeats > 0) {
    rows.push({ row: seatRows + 1, back: [...LETTERS.slice(0, backRowSeats)].map((letter) => `${seatRows + 1}${letter}`) });
  }
  return rows;
}

const layoutSeats = (layout) => layout.flatMap((row) => row.back || [...row.left, ...row.right]);

function parseReserved(value) {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

const SCHEDULE_SELECT = `
  SELECT s.id, s.route_id AS routeId, DATE_FORMAT(s.departure_at, '%Y-%m-%d %H:%i') AS departureAt, DATE_FORMAT(s.arrival_at, '%Y-%m-%d %H:%i') AS arrivalAt,
         TIMESTAMPDIFF(MINUTE, s.departure_at, s.arrival_at) AS durationMinutes, s.fare, s.currency, s.reserved_seats AS reservedSeats,
         s.schedule_status AS scheduleStatus, s.operating_days AS operatingDays,
         DATE_FORMAT(s.effective_until, '%Y-%m-%d') AS effectiveUntil,
         r.origin_city AS fromCity, r.destination_city AS toCity,
         r.boarding_point AS boardingPoint, r.dropping_point AS droppingPoint, r.distance_km AS distanceKm,
         b.bus_number AS busNumber, b.bus_type AS busType, b.seat_rows AS seatRows, b.seats_left AS seatsLeft,
         b.seats_right AS seatsRight, b.back_row_seats AS backRowSeats, b.amenities, b.vehicle_category AS vehicleCategory,
         o.name AS operator, o.logo_url AS operatorLogo, o.phone AS operatorPhone,
         o.luggage_policy AS luggagePolicy, o.cancellation_policy AS cancellationPolicy
  FROM bus_schedules s
  JOIN bus_routes r ON r.id = s.route_id
  JOIN buses b ON b.id = s.bus_id
  JOIN bus_operators o ON o.id = b.operator_id`;

function mapSchedule(row, taken = [], stops = [], travelDate = null) {
  const layoutInput = {
    seatRows: Number(row.seatRows),
    seatsLeft: Number(row.seatsLeft),
    seatsRight: Number(row.seatsRight),
    backRowSeats: Number(row.backRowSeats),
  };
  const layout = seatLayout(layoutInput);
  const seats = layoutSeats(layout);
  const reserved = parseReserved(row.reservedSeats).filter((seat) => seats.includes(seat));
  const unavailable = new Set([...reserved, ...taken]);
  const durationMinutes = Number(row.durationMinutes);
  const departureAt = travelDate ? dateAtTime(travelDate, row.departureAt) : row.departureAt;
  const arrivalAt = travelDate ? arrivalForDate(departureAt, durationMinutes) : row.arrivalAt;
  return {
    id: Number(row.id),
    operator: row.operator,
    operatorLogo: row.operatorLogo,
    operatorPhone: row.operatorPhone,
    luggagePolicy: row.luggagePolicy,
    cancellationPolicy: row.cancellationPolicy,
    vehicleCategory: row.vehicleCategory,
    busNumber: row.busNumber,
    busType: row.busType,
    amenities: String(row.amenities || "").split(",").map((item) => item.trim()).filter(Boolean),
    fromCity: row.fromCity,
    toCity: row.toCity,
    boardingPoint: row.boardingPoint,
    droppingPoint: row.droppingPoint,
    stops,
    distanceKm: row.distanceKm === null ? null : Number(row.distanceKm),
    departureAt,
    arrivalAt,
    durationMinutes,
    fare: Number(row.fare),
    currency: row.currency,
    scheduleStatus: row.scheduleStatus,
    totalSeats: seats.length,
    availableSeats: seats.filter((seat) => !unavailable.has(seat)).length,
    layout,
    reservedSeats: reserved,
    occupiedSeats: taken.filter((seat) => seats.includes(seat)),
  };
}

/** A schedule without its seat map, for lists and confirmations. */
function tripSummary(schedule) {
  const summary = { ...schedule };
  delete summary.layout;
  delete summary.reservedSeats;
  delete summary.occupiedSeats;
  return summary;
}

/**
 * Seats held by other bookings. Inside a booking transaction pass `{ locking: true }`: a plain SELECT
 * reads the transaction's REPEATABLE READ snapshot, which can predate a booking that committed while
 * this one waited for the schedule lock. TiDB does not support LOCK IN SHARE MODE, so this uses FOR UPDATE.
 */
async function takenSeats(connection, scheduleIds, travelDate, excludeBookingId = 0, { locking = false } = {}) {
  if (!scheduleIds.length) return new Map();
  const [rows] = await connection.query(
    `SELECT b.schedule_id AS scheduleId, p.seat_number AS seat
     FROM bus_booking_passengers p JOIN bus_bookings b ON b.id = p.booking_id
     WHERE b.schedule_id IN (?) AND b.travel_date = ? AND b.id <> ? AND ${holdsSeats("b")}${locking ? " FOR UPDATE" : ""}`,
    [scheduleIds, travelDate, excludeBookingId],
  );
  const bySchedule = new Map();
  for (const row of rows) {
    const key = Number(row.scheduleId);
    bySchedule.set(key, [...(bySchedule.get(key) || []), row.seat]);
  }
  return bySchedule;
}

/** Active stops of each route in travel order. */
async function routeStops(connection, routeIds) {
  if (!routeIds.length) return new Map();
  const [rows] = await connection.query(
    `SELECT route_id AS routeId, stop_name AS name, stop_type AS type, minutes_from_departure AS minutesFromDeparture
     FROM bus_route_stops WHERE route_id IN (?) AND status = 'active' ORDER BY route_id, stop_order`,
    [routeIds],
  );
  const byRoute = new Map();
  for (const row of rows) {
    const key = Number(row.routeId);
    const stop = {
      name: row.name,
      type: row.type,
      minutesFromDeparture: row.minutesFromDeparture === null ? null : Number(row.minutesFromDeparture),
    };
    byRoute.set(key, [...(byRoute.get(key) || []), stop]);
  }
  return byRoute;
}

/** Where a traveller may get on and off: the route's bus parks plus its boarding/dropping stops. */
export function boardingOptions(schedule) {
  const named = (value) => (value ? [value] : []);
  const stops = schedule.stops || [];
  const unique = (list) => [...new Set(list)];
  return {
    boarding: unique([
      ...named(schedule.boardingPoint),
      ...stops.filter((stop) => stop.type === "boarding" || stop.type === "both").map((stop) => stop.name),
    ]),
    dropping: unique([
      ...stops.filter((stop) => stop.type === "dropping" || stop.type === "both").map((stop) => stop.name),
      ...named(schedule.droppingPoint),
    ]),
  };
}

function pickPoint(value, allowed, label) {
  const point = String(value || "").trim();
  if (!point) return allowed[0] || null;
  if (!allowed.includes(point)) throw new HttpError(400, `Choose a ${label} point served by this bus.`);
  return point;
}

function validatePassengers(passengers) {
  if (!Array.isArray(passengers) || passengers.length < 1 || passengers.length > MAX_SEATS_PER_BOOKING) {
    throw new HttpError(400, `Choose between 1 and ${MAX_SEATS_PER_BOOKING} seats.`);
  }
  const list = passengers.map((passenger) => {
    const seat = String(passenger?.seat || "").trim().toUpperCase();
    const fullName = String(passenger?.fullName || "").trim().replace(/\s+/g, " ");
    const age = Number(passenger?.age);
    const gender = passenger?.gender ? String(passenger.gender) : null;
    if (!/^\d{1,2}[A-F]$/.test(seat)) throw new HttpError(400, "Each passenger needs a seat.");
    if (fullName.length < 2 || fullName.length > 180) throw new HttpError(400, "Enter each passenger’s full name.");
    if (!Number.isInteger(age) || age < 0 || age > 120) throw new HttpError(400, "Enter a valid age for each passenger.");
    if (gender && !["male", "female", "other"].includes(gender)) throw new HttpError(400, "Choose a valid gender.");
    return { seat, fullName, age, gender };
  });
  if (new Set(list.map((item) => item.seat)).size !== list.length) throw new HttpError(400, "Each passenger needs a different seat.");
  return list;
}

const BusBooking = {
  async cities() {
    const [rows] = await pool.execute(
      `SELECT DISTINCT r.origin_city AS fromCity, r.destination_city AS toCity
       FROM bus_routes r
       ORDER BY r.origin_city, r.destination_city`
    );
    return rows;
  },

  async search({ from, to, date, passengers, category, departureTime }) {
    const origin = String(from || "").trim();
    const destination = String(to || "").trim();
    if (!origin || !destination || origin.toLowerCase() === destination.toLowerCase()) {
      throw new HttpError(400, "Choose two different cities.");
    }
    if (!isIsoDate(date) || date < todayInNepal()) throw new HttpError(400, "Choose today or a later travel date.");
    const seatsWanted = passengers === undefined || passengers === "" ? 1 : Number(passengers);
    if (!Number.isInteger(seatsWanted) || seatsWanted < 1 || seatsWanted > MAX_SEATS_PER_BOOKING) {
      throw new HttpError(400, `Choose between 1 and ${MAX_SEATS_PER_BOOKING} passengers.`);
    }
    const vehicle = category ? String(category) : "";
    if (vehicle && !CATEGORIES.includes(vehicle)) throw new HttpError(400, "Choose bus or jeep.");
    const requestedTime = String(departureTime || "").trim();
    const targetMinute = requestedTime ? minuteOfDay(requestedTime) : null;
    if (requestedTime && targetMinute === null) throw new HttpError(400, "Enter a valid departure time (HH:MM) or leave it blank for Any Time.");

    const [rows] = await pool.execute(
      `${SCHEDULE_SELECT}
       WHERE LOWER(r.origin_city) = LOWER(?) AND LOWER(r.destination_city) = LOWER(?)
         AND ${occurrenceSql}
         AND TIMESTAMP(?, TIME(s.departure_at)) > ?
         AND s.schedule_status = 'scheduled' AND r.status = 'active' AND b.status = 'active' AND o.status = 'active'
         AND (? = '' OR b.vehicle_category = ?)
       ORDER BY TIME(s.departure_at), s.id`,
      [origin, destination, date, date, date, date, nepalNow(), vehicle, vehicle],
    );
    const [taken, stops] = await Promise.all([
      takenSeats(pool, rows.map((row) => Number(row.id)), date),
      routeStops(pool, [...new Set(rows.map((row) => Number(row.routeId)))]),
    ]);
    const trips = rows
      .map((row) => tripSummary(mapSchedule(row, taken.get(Number(row.id)) || [], stops.get(Number(row.routeId)) || [], date)))
      .filter((trip) => trip.availableSeats >= seatsWanted);
    return trips
      .map((trip) => {
        const departureMinute = minuteOfDay(String(trip.departureAt).slice(11, 16));
        return {
          ...trip,
          departureTimeDifferenceMinutes: targetMinute === null || departureMinute === null ? null : departureMinute - targetMinute,
        };
      })
      .sort((a, b) => {
        if (targetMinute !== null) {
          const distance = Math.abs(a.departureTimeDifferenceMinutes) - Math.abs(b.departureTimeDifferenceMinutes);
          if (distance) return distance;
        }
        return String(a.departureAt).localeCompare(String(b.departureAt)) || Number(a.id) - Number(b.id);
      });
  },

  async suggestions(query) {
    if (!isIsoDate(query.date) || query.date < todayInNepal()) return [];
    const suggestions = [];
    const dates = [];
    const base = new Date(`${query.date}T00:00:00Z`);
    for (let offset = 1; offset <= 30; offset += 1) {
      const date = new Date(base);
      date.setUTCDate(date.getUTCDate() + offset);
      dates.push(date.toISOString().slice(0, 10));
    }
    const dateRows = dates.map(() => "SELECT CAST(? AS DATE) AS travelDate").join(" UNION ALL ");
    const [rows] = await pool.execute(
      `SELECT DISTINCT d.travelDate
       FROM (${dateRows}) d
       JOIN bus_schedules s ON DATE(s.departure_at) <= d.travelDate
         AND (s.effective_until IS NULL OR s.effective_until >= d.travelDate)
         AND (s.operating_days IS NULL OR JSON_LENGTH(s.operating_days) = 0
              OR JSON_CONTAINS(s.operating_days, JSON_QUOTE(DAYNAME(d.travelDate))))
       JOIN bus_routes r ON r.id = s.route_id AND r.status = 'active'
       JOIN buses b ON b.id = s.bus_id AND b.status = 'active'
       JOIN bus_operators o ON o.id = b.operator_id AND o.status = 'active'
       WHERE LOWER(r.origin_city) = LOWER(?) AND LOWER(r.destination_city) = LOWER(?)
         AND s.schedule_status = 'scheduled'
         AND TIMESTAMP(d.travelDate, TIME(s.departure_at)) > ?
         AND (? = '' OR b.vehicle_category = ?)
       ORDER BY d.travelDate`,
      [...dates, String(query.from || "").trim(), String(query.to || "").trim(), nepalNow(), String(query.category || ""), String(query.category || "")],
    );
    for (const row of rows) {
      if (suggestions.length >= 5) break;
      const date = String(row.travelDate).slice(0, 10);
      const departures = await this.search({ ...query, date });
      if (departures.length) suggestions.push({ date, departures: departures.slice(0, 3) });
    }
    return suggestions;
  },

  async schedule(id, requestedDate = null) {
    const scheduleId = Number(id);
    if (!Number.isSafeInteger(scheduleId) || scheduleId < 1) throw new HttpError(400, "Invalid bus schedule.");
    const [rows] = await pool.execute(
      `${SCHEDULE_SELECT} WHERE s.id = ? AND r.status = 'active' AND b.status = 'active' AND o.status = 'active' LIMIT 1`,
      [scheduleId],
    );
    if (!rows.length) throw new HttpError(404, "This bus is no longer available.");
    const date = requestedDate || String(rows[0].departureAt).slice(0, 10);
    if (!isIsoDate(date) || date < todayInNepal() || !runsOnDate(rows[0], date)) throw new HttpError(404, "This bus is not scheduled on that date.");
    const [taken, stops] = await Promise.all([takenSeats(pool, [scheduleId], date), routeStops(pool, [Number(rows[0].routeId)])]);
    const schedule = mapSchedule(rows[0], taken.get(scheduleId) || [], stops.get(Number(rows[0].routeId)) || [], date);
    return { ...schedule, points: boardingOptions(schedule) };
  },

  async create(input = {}, { customerId = null, idempotencyKey } = {}) {
    if (!UUID.test(String(idempotencyKey || ""))) throw new HttpError(400, "A valid Idempotency-Key header is required.");
    const scheduleId = Number(input.scheduleId);
    const contactName = String(input.contactName || "").trim().replace(/\s+/g, " ");
    const contactEmail = String(input.contactEmail || "").trim().toLowerCase();
    const contactPhone = String(input.contactPhone || "").trim();
    if (!Number.isSafeInteger(scheduleId) || scheduleId < 1) throw new HttpError(400, "Choose a bus.");
    if (contactName.length < 2 || contactName.length > 180) throw new HttpError(400, "Enter the contact name.");
    if (contactEmail.length > 254 || !EMAIL.test(contactEmail)) throw new HttpError(400, "Enter a valid contact email.");
    if (!PHONE.test(contactPhone)) throw new HttpError(400, "Enter a valid contact phone number.");
    const passengers = validatePassengers(input.passengers);
    const requestedDate = input.travelDate ? String(input.travelDate) : null;
    if (requestedDate && (!isIsoDate(requestedDate) || requestedDate < todayInNepal())) throw new HttpError(400, "Choose today or a later travel date.");
    const requestedBoarding = String(input.boardingPoint || "").trim();
    const requestedDropping = String(input.droppingPoint || "").trim();
    const requestHash = createHash("sha256")
      .update(JSON.stringify({ scheduleId, travelDate: requestedDate, contactName, contactEmail, contactPhone, passengers, requestedBoarding, requestedDropping }))
      .digest("hex");

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [existing] = await connection.execute(
        "SELECT booking_reference AS reference, request_hash AS requestHash FROM bus_bookings WHERE idempotency_key = ? LIMIT 1",
        [idempotencyKey],
      );
      if (existing.length) {
        if (existing[0].requestHash !== requestHash) throw new HttpError(409, "This booking request key was already used for different details.");
        await connection.commit();
        return this.getByReference(existing[0].reference);
      }

      // Locking the schedule row serialises bookings for the same bus so two people can't take one seat.
      const [scheduleRows] = await connection.execute(
        `${SCHEDULE_SELECT}
         WHERE s.id = ? AND s.schedule_status = 'scheduled'
           AND r.status = 'active' AND b.status = 'active' AND o.status = 'active'
         LIMIT 1 FOR UPDATE`,
        [scheduleId],
      );
      if (!scheduleRows.length) throw new HttpError(409, "This bus is no longer open for booking.");
      const template = scheduleRows[0];
      const travelDate = requestedDate || String(template.departureAt).slice(0, 10);
      if (!runsOnDate(template, travelDate)) throw new HttpError(409, "This bus is not scheduled on that date.");
      const taken = (await takenSeats(connection, [scheduleId], travelDate, 0, { locking: true })).get(scheduleId) || [];
      const stops = (await routeStops(connection, [Number(scheduleRows[0].routeId)])).get(Number(scheduleRows[0].routeId)) || [];
      const schedule = mapSchedule(template, taken, stops, travelDate);
      if (schedule.departureAt <= nepalNow().slice(0, 16)) throw new HttpError(409, "This bus has already departed.");
      const points = boardingOptions(schedule);
      const boardingPoint = pickPoint(requestedBoarding, points.boarding, "boarding");
      const droppingPoint = pickPoint(requestedDropping, points.dropping, "dropping");
      if (boardingPoint && boardingPoint === droppingPoint) throw new HttpError(400, "Choose different boarding and dropping points.");
      const seats = new Set(layoutSeats(schedule.layout));
      const unavailable = new Set([...schedule.reservedSeats, ...schedule.occupiedSeats]);
      for (const passenger of passengers) {
        if (!seats.has(passenger.seat)) throw new HttpError(400, `Seat ${passenger.seat} doesn’t exist on this bus.`);
        if (unavailable.has(passenger.seat)) throw new HttpError(409, `Seat ${passenger.seat} was just taken. Choose another seat.`);
      }

      const totals = priceTotals(schedule.fare * passengers.length, await Settings.servicePricing("bus", connection));
      const reference = `BUS-${randomBytes(12).toString("hex").toUpperCase()}`;
      const [insert] = await connection.execute(
        `INSERT INTO bus_bookings (
           booking_reference, schedule_id, travel_date, user_id, contact_name, contact_email, contact_phone, seat_count, base_amount,
           discount_amount, tax_amount, service_fee, total_amount, currency, idempotency_key, request_hash,
           boarding_point, dropping_point
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          reference, scheduleId, travelDate, customerId, contactName, contactEmail, contactPhone, passengers.length, totals.subtotal,
          totals.discount, totals.tax, totals.serviceFee, totals.total, schedule.currency, idempotencyKey, requestHash,
          boardingPoint, droppingPoint,
        ],
      );
      for (const passenger of passengers) {
        await connection.execute(
          "INSERT INTO bus_booking_passengers (booking_id, seat_number, full_name, age, gender) VALUES (?, ?, ?, ?, ?)",
          [insert.insertId, passenger.seat, passenger.fullName, passenger.age, passenger.gender],
        );
      }
      await connection.commit();
      return this.getByReference(reference);
    } catch (error) {
      await connection.rollback();
      if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "This booking was already submitted. Refresh to see it.");
      throw error;
    } finally {
      connection.release();
    }
  },

  async getByReference(reference) {
    const [rows] = await pool.execute(
      `SELECT bk.id, bk.boarding_point AS boardingPoint, bk.dropping_point AS droppingPoint,
              bk.booking_reference AS bookingReference, bk.contact_name AS contactName, bk.contact_email AS contactEmail,
              bk.contact_phone AS contactPhone, bk.seat_count AS seatCount, bk.base_amount AS subtotal,
              bk.discount_amount AS discount, bk.tax_amount AS tax, bk.service_fee AS serviceFee, bk.total_amount AS totalAmount,
              bk.currency, bk.status, bk.payment_status AS paymentStatus, bk.created_at AS createdAt, bk.schedule_id AS scheduleId,
              DATE_FORMAT(bk.travel_date, '%Y-%m-%d') AS travelDate,
              sp.provider AS paymentProvider, sp.payment_status AS attemptPaymentStatus,
              bk.status = 'PENDING' AND bk.payment_status = 'PENDING'
                AND bk.created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE
                AND (sp.payment_status IS NULL OR sp.payment_status = 'PENDING') AS holdActive,
              TIMESTAMPDIFF(SECOND, NOW(), bk.created_at + INTERVAL ${HOLD_MINUTES} MINUTE) AS holdSeconds
       FROM bus_bookings bk
       LEFT JOIN service_payments sp ON sp.booking_type = 'bus' AND sp.booking_id = bk.id
       WHERE bk.booking_reference = ? LIMIT 1`,
      [reference],
    );
    if (!rows.length) return null;
    const booking = rows[0];
    const [[scheduleRows], [passengerRows]] = await Promise.all([
      pool.execute(`${SCHEDULE_SELECT} WHERE s.id = ? LIMIT 1`, [booking.scheduleId]),
      pool.execute(
        "SELECT seat_number AS seat, full_name AS fullName, age, gender FROM bus_booking_passengers WHERE booking_id = ? ORDER BY id",
        [booking.id],
      ),
    ]);
    const stops = (await routeStops(pool, [Number(scheduleRows[0].routeId)])).get(Number(scheduleRows[0].routeId)) || [];
    const trip = tripSummary(mapSchedule(scheduleRows[0], [], stops, booking.travelDate));
    delete trip.availableSeats;
    return {
      bookingReference: booking.bookingReference,
      boardingPoint: booking.boardingPoint || trip.boardingPoint,
      droppingPoint: booking.droppingPoint || trip.droppingPoint,
      contactName: booking.contactName,
      contactEmail: booking.contactEmail,
      contactPhone: booking.contactPhone,
      seatCount: Number(booking.seatCount),
      subtotal: Number(booking.subtotal),
      discount: Number(booking.discount),
      tax: Number(booking.tax),
      serviceFee: Number(booking.serviceFee),
      totalAmount: Number(booking.totalAmount),
      currency: booking.currency,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      attemptPaymentStatus: booking.attemptPaymentStatus,
      paymentProvider: booking.paymentProvider,
      createdAt: booking.createdAt,
      travelDate: booking.travelDate,
      holdExpiresInSeconds: Number(booking.holdActive) ? Math.max(0, Number(booking.holdSeconds)) : 0,
      holdExpired: booking.status === "PENDING" && !Number(booking.holdActive) && !["FAILED", "CANCELLED"].includes(booking.attemptPaymentStatus),
      passengers: passengerRows.map((row) => ({ ...row, age: Number(row.age) })),
      trip,
    };
  },

  /** The customer account that made a booking: undefined if the booking doesn't exist, null for a guest booking. */
  async ownerId(reference) {
    const [rows] = await pool.execute("SELECT user_id AS userId FROM bus_bookings WHERE booking_reference = ? LIMIT 1", [reference]);
    if (!rows.length) return undefined;
    return rows[0].userId === null ? null : Number(rows[0].userId);
  },

  /** Revalidates the selected seats on every payment attempt; released seats can be taken even before the original hold would expire. */
  async assertSeatsStillHeld(connection, bookingId) {
    const [rows] = await connection.execute(
      "SELECT schedule_id AS scheduleId, DATE_FORMAT(travel_date, '%Y-%m-%d') AS travelDate FROM bus_bookings WHERE id = ?",
      [bookingId],
    );
    const booking = rows[0];
    if (!booking) return;
    const [scheduleRows] = await connection.execute(
      "SELECT reserved_seats AS reservedSeats, departure_at AS departureAt, arrival_at AS arrivalAt, operating_days AS operatingDays, DATE_FORMAT(effective_until, '%Y-%m-%d') AS effectiveUntil FROM bus_schedules WHERE id = ? FOR UPDATE",
      [booking.scheduleId],
    );
    const schedule = scheduleRows[0];
    if (!schedule || !runsOnDate(schedule, booking.travelDate)) throw new HttpError(409, "This bus is no longer scheduled for your travel date.");
    const departureAt = dateAtTime(booking.travelDate, schedule.departureAt);
    if (departureAt <= nepalNow().slice(0, 16)) throw new HttpError(409, "This bus has already departed.");
    const [mine] = await connection.execute("SELECT seat_number AS seat FROM bus_booking_passengers WHERE booking_id = ?", [bookingId]);
    const others = new Set([
      ...((await takenSeats(connection, [Number(booking.scheduleId)], booking.travelDate, bookingId, { locking: true })).get(Number(booking.scheduleId)) || []),
      ...parseReserved(schedule.reservedSeats),
    ]);
    const lost = mine.map((row) => row.seat).filter((seat) => others.has(seat));
    if (lost.length) {
      throw new HttpError(409, `The hold on seat ${lost.join(", ")} expired and it was booked by someone else. Please book again.`);
    }
  },
};

export default BusBooking;
