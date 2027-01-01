import pool from "../db.js";
import { hasCapacity, rankFlightTimes } from "./flightSearchRules.js";
import { todayInNepal } from "../../../lib/format.js";

/** Unpaid bookings hold their seats this long; after that the seats are offered again. */
export const HOLD_MINUTES = 30;
export const CABIN_CLASSES = ["economy", "premium_economy", "business", "first"];
export const NEPAL_COUNTRY = "NP";
const NEPAL_ZONE = "Asia/Kathmandu";
export const holdsSeats = (alias, paymentAlias = "dp") =>
  `(${alias}.booking_status IN ('CONFIRMED','COMPLETED') OR (${alias}.booking_status = 'PENDING_PAYMENT' AND ${alias}.created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE AND (${paymentAlias}.payment_status IS NULL OR ${paymentAlias}.payment_status = 'PENDING')))`;

/** "AB-CD" means seats A and B, an aisle, then C and D. */
export function seatMap(rows, columns) {
  const count = Number(rows);
  const pattern = String(columns || "");
  if (!count || !/^[A-K]{1,4}(-[A-K]{1,4}){0,2}$/.test(pattern)) return null;
  const blocks = pattern.split("-").map((block) => [...block]);
  return {
    columns: pattern,
    rows: Array.from({ length: count }, (_, index) => ({
      row: index + 1,
      blocks: blocks.map((block) => block.map((letter) => `${index + 1}${letter}`)),
    })),
  };
}

export const mapSeats = (map) => (map ? map.rows.flatMap((row) => row.blocks.flat()) : []);

/** Seats taken on one dated flight, counting both outbound and return legs of other bookings. */
export async function takenSeats(connection, scheduleId, date, excludeBookingId = 0) {
  const [rows] = await connection.execute(
    `SELECT p.seat_number AS seat FROM passengers p JOIN bookings b ON b.id = p.booking_id
     LEFT JOIN demo_payments dp ON dp.booking_id = b.id
     WHERE b.flight_schedule_id = ? AND b.travel_date = ? AND b.id <> ? AND p.seat_number IS NOT NULL AND ${holdsSeats("b")}
     UNION ALL
     SELECT p.return_seat_number FROM passengers p JOIN bookings b ON b.id = p.booking_id
     LEFT JOIN demo_payments dp ON dp.booking_id = b.id
     WHERE b.return_schedule_id = ? AND b.return_date = ? AND b.id <> ? AND p.return_seat_number IS NOT NULL AND ${holdsSeats("b")}`,
    [scheduleId, date, excludeBookingId, scheduleId, date, excludeBookingId],
  );
  return rows.map((row) => row.seat);
}

/** Seated travellers (infants sit on a lap) holding a place on one dated flight. */
export async function seatedCount(connection, scheduleId, date, excludeBookingId = 0) {
  const [[row]] = await connection.execute(
    `SELECT COUNT(*) AS n FROM passengers p JOIN bookings b ON b.id = p.booking_id
     LEFT JOIN demo_payments dp ON dp.booking_id = b.id
     WHERE p.passenger_type <> 'INFANT' AND b.id <> ? AND ${holdsSeats("b")}
       AND ((b.flight_schedule_id = ? AND b.travel_date = ?) OR (b.return_schedule_id = ? AND b.return_date = ?))`,
    [excludeBookingId, scheduleId, date, scheduleId, date],
  );
  return Number(row.n);
}

const SOLD_SEATS = `(
  SELECT COUNT(*) FROM passengers p JOIN bookings b ON b.id = p.booking_id
  LEFT JOIN demo_payments dp ON dp.booking_id = b.id
  WHERE p.passenger_type <> 'INFANT' AND ${holdsSeats("b")}
    AND ((b.flight_schedule_id = fs.id AND b.travel_date = search.travel_date)
      OR (b.return_schedule_id = fs.id AND b.return_date = search.travel_date))
)`;

const SCHEDULE_COLUMNS = `
  fs.id, al.airline_name AS airline, al.iata_code AS airlineCode, al.logo_url AS airlineLogo,
  fs.flight_number AS flightNumber,
  dep.iata_code AS fromCode, dep.city AS fromCity, dep.airport_name AS fromAirport, dep.country_code AS fromCountry, dep.timezone AS fromZone,
  arr.iata_code AS toCode, arr.city AS toCity, arr.airport_name AS toAirport, arr.country_code AS toCountry, arr.timezone AS toZone,
  DATE_FORMAT(fs.departure_at, '%H:%i') AS dep, DATE_FORMAT(fs.arrival_at, '%H:%i') AS arr,
  DATEDIFF(fs.arrival_at, fs.departure_at) AS arrivalDayOffset,
  fs.operating_days AS operatingDays,
  DATE_FORMAT(COALESCE(fs.effective_from, fs.departure_at), '%Y-%m-%d') AS validFrom,
  DATE_FORMAT(fs.effective_until, '%Y-%m-%d') AS validUntil,
  fs.data_source AS dataSource, fs.source_url AS sourceUrl, DATE_FORMAT(fs.source_checked_on, '%Y-%m-%d') AS sourceCheckedOn,
  fs.aircraft, fs.baggage_kg AS baggageKg, fs.cabin_baggage_kg AS cabinBaggageKg,
  fs.seat_capacity AS seatCapacity, fs.seat_rows AS seatRows, fs.seat_columns AS seatColumns,
  ${SOLD_SEATS} AS seatsSold`;

const SCHEDULE_FROM = `
  FROM flight_schedules fs
  JOIN airlines al ON al.id = fs.airline_id AND al.is_active = TRUE
  JOIN airports dep ON dep.id = fs.departure_airport_id AND dep.is_active = TRUE
  JOIN airports arr ON arr.id = fs.arrival_airport_id AND arr.is_active = TRUE
  CROSS JOIN (SELECT CAST(? AS DATE) AS travel_date) AS search`;

const RUNS_ON_DATE = `
  fs.schedule_status = 'scheduled'
  AND COALESCE(fs.effective_from, DATE(fs.departure_at)) <= search.travel_date
  AND (fs.effective_until IS NULL OR fs.effective_until >= search.travel_date)
  AND (fs.operating_days IS NULL OR JSON_LENGTH(fs.operating_days) = 0
       OR JSON_CONTAINS(fs.operating_days, JSON_QUOTE(DAYNAME(search.travel_date))))`;

/** Fares shown in search: published (bookable) and unverified (an estimate only), valid at departure. */
const FARE_SHOWN = `
  f.fare_status IN ('published', 'unverified')
  AND (f.valid_from IS NULL OR f.valid_from <= TIMESTAMP(search.travel_date, TIME(fs.departure_at)))
  AND (f.valid_until IS NULL OR f.valid_until > TIMESTAMP(search.travel_date, TIME(fs.departure_at)))`;

const FARE_COLUMNS = `
  f.id, f.flight_schedule_id AS scheduleId, f.amount AS price, f.currency, f.fare_type AS fareType, f.fare_status AS status,
  f.fare_source AS source, f.source_verified_at AS verifiedAt, f.valid_until AS validUntil, f.cabin_class AS cabinClass,
  f.refundable, f.checked_baggage_kg AS baggageKg, f.cabin_baggage_kg AS cabinBaggageKg,
  f.cancellation_policy AS cancellationPolicy, f.booking_conditions AS bookingConditions`;

const numberOrNull = (value) => (value === null || value === undefined ? null : Number(value));

/** Minutes east of UTC for a time zone at one instant, or null for an unknown zone. */
function zoneOffset(timeZone, instant) {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(new Date(instant))
        .map((part) => [part.type, part.value]),
    );
    return Math.round((Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - instant) / 60000);
  } catch {
    return null;
  }
}

/** A local airport date + time as a UTC instant. Times in flight_schedules are local to each airport. */
function localInstant(date, time, timeZone) {
  const naive = Date.parse(`${date}T${time}:00Z`);
  const offset = zoneOffset(timeZone || NEPAL_ZONE, naive);
  return offset === null ? naive : naive - offset * 60000;
}

/** Flight time between two local airport times, across time zones. */
export function flightMinutes({ date, dep, arrivalDate, arr, fromZone, toZone }) {
  return Math.round((localInstant(arrivalDate, arr, toZone) - localInstant(date, dep, fromZone)) / 60000);
}

export const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

function parseDays(value) {
  if (!value) return null;
  const days = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(days) ? days : null;
}

function mapFare(row, schedule) {
  const price = numberOrNull(row.price);
  const bookable = row.status === "published" && price !== null && price > 0 && /^[A-Z]{3}$/.test(row.currency || "");
  return {
    id: Number(row.id),
    cabinClass: row.cabinClass,
    fareType: row.fareType,
    price,
    currency: row.currency,
    status: row.status,
    bookable,
    refundable: row.refundable === null ? null : Boolean(Number(row.refundable)),
    baggageKg: numberOrNull(row.baggageKg) ?? schedule.baggageKg,
    cabinBaggageKg: numberOrNull(row.cabinBaggageKg) ?? schedule.cabinBaggageKg,
    cancellationPolicy: row.cancellationPolicy || null,
    bookingConditions: row.bookingConditions || null,
    validUntil: row.validUntil,
    source: row.source || null,
    verifiedAt: row.verifiedAt,
  };
}

function mapSchedule(row, date) {
  const capacity = numberOrNull(row.seatCapacity);
  const arrivalDate = addDays(date, Number(row.arrivalDayOffset || 0));
  const departs = localInstant(date, row.dep, row.fromZone);
  const international = row.fromCountry !== NEPAL_COUNTRY || row.toCountry !== NEPAL_COUNTRY;
  return {
    id: Number(row.id),
    source: "database",
    airline: row.airline,
    airlineCode: row.airlineCode,
    airlineLogo: row.airlineLogo || null,
    flightNumber: row.flightNumber,
    fromCode: row.fromCode,
    fromCity: row.fromCity,
    fromAirport: row.fromAirport,
    fromCountry: row.fromCountry,
    toCode: row.toCode,
    toCity: row.toCity,
    toAirport: row.toAirport,
    toCountry: row.toCountry,
    scope: international ? "international" : "domestic",
    travelDate: date,
    arrivalDate,
    dep: row.dep,
    arr: row.arr,
    arrivalDayOffset: Number(row.arrivalDayOffset || 0),
    mins: flightMinutes({ date, dep: row.dep, arrivalDate, arr: row.arr, fromZone: row.fromZone, toZone: row.toZone }),
    departsAt: new Date(departs).toISOString(),
    stops: 0,
    operatingDays: parseDays(row.operatingDays),
    validFrom: row.validFrom,
    validUntil: row.validUntil,
    schedule: {
      dataSource: row.dataSource || null,
      sourceUrl: row.sourceUrl || null,
      checkedOn: row.sourceCheckedOn || null,
      verified: Boolean(row.sourceUrl && row.sourceCheckedOn),
    },
    aircraft: row.aircraft,
    baggageKg: numberOrNull(row.baggageKg),
    cabinBaggageKg: numberOrNull(row.cabinBaggageKg),
    seatCapacity: capacity,
    seatsAvailable: capacity === null ? null : Math.max(0, capacity - Number(row.seatsSold || 0)),
    seatRows: row.seatRows,
    seatColumns: row.seatColumns,
    seatSelection: Boolean(seatMap(row.seatRows, row.seatColumns)),
  };
}

const CABIN_ORDER = "FIELD(f.cabin_class, 'economy', 'premium_economy', 'business', 'first')";

async function faresFor(connection, scheduleIds, date, { fareId = null } = {}) {
  if (!scheduleIds.length) return [];
  const [rows] = await connection.query(
    `SELECT ${FARE_COLUMNS}
     FROM fares f
     JOIN flight_schedules fs ON fs.id = f.flight_schedule_id
     CROSS JOIN (SELECT CAST(? AS DATE) AS travel_date) AS search
     WHERE f.flight_schedule_id IN (?) AND ${FARE_SHOWN} ${fareId ? "AND f.id = ?" : ""}
     ORDER BY ${CABIN_ORDER}, (f.fare_status = 'published') DESC, f.amount ASC, f.id ASC`,
    fareId ? [date, scheduleIds, fareId] : [date, scheduleIds],
  );
  return rows;
}

const departed = (flight) => Date.parse(flight.departsAt) <= Date.now();

const Flight = {
  /** Airport pairs with an active schedule. When a date is supplied, recurring weekdays and schedule expiry match search. */
  async routes(date = null) {
    if (date) {
      const [rows] = await pool.execute(
        `SELECT DISTINCT dep.iata_code AS fromCode, dep.city AS fromCity, dep.country_code AS fromCountry,
                arr.iata_code AS toCode, arr.city AS toCity, arr.country_code AS toCountry
         FROM flight_schedules fs
         JOIN airlines al ON al.id = fs.airline_id AND al.is_active = TRUE
         JOIN airports dep ON dep.id = fs.departure_airport_id AND dep.is_active = TRUE
         JOIN airports arr ON arr.id = fs.arrival_airport_id AND arr.is_active = TRUE
         CROSS JOIN (SELECT CAST(? AS DATE) AS travel_date) AS search
         WHERE fs.schedule_status = 'scheduled' AND ${RUNS_ON_DATE}
         ORDER BY fromCity, fromCode, toCity, toCode`,
        [date],
      );
      return rows;
    }

    const [rows] = await pool.execute(
      `SELECT DISTINCT dep.iata_code AS fromCode, dep.city AS fromCity, dep.country_code AS fromCountry,
              arr.iata_code AS toCode, arr.city AS toCity, arr.country_code AS toCountry
       FROM flight_schedules fs
       JOIN airlines al ON al.id = fs.airline_id AND al.is_active = TRUE
       JOIN airports dep ON dep.id = fs.departure_airport_id AND dep.is_active = TRUE
       JOIN airports arr ON arr.id = fs.arrival_airport_id AND arr.is_active = TRUE
       WHERE fs.schedule_status = 'scheduled' AND (fs.effective_until IS NULL OR fs.effective_until >= ?)
       ORDER BY fromCity, fromCode, toCity, toCode`,
      [todayInNepal()],
    );
    return rows;
  },

  /**
   * Scheduled flights on a date with every fare shown for them. A flight without a bookable fare is still
   * listed (its schedule is real), but it can't be booked.
   */
  async search({ from, to, date, cabinClass = null, departureTime = null, seatsNeeded = 1 }) {
    const [rows] = await pool.execute(
      `SELECT ${SCHEDULE_COLUMNS} ${SCHEDULE_FROM}
       WHERE dep.iata_code = ? AND arr.iata_code = ? AND ${RUNS_ON_DATE}
       ORDER BY fs.departure_at ASC, fs.id ASC`,
      [date, from, to],
    );
    const flights = rows.map((row) => mapSchedule(row, date)).filter((flight) => !departed(flight));
    const fareRows = await faresFor(pool, flights.map((flight) => flight.id), date);
    const results = [];
    for (const flight of flights) {
      const all = fareRows.filter((fare) => Number(fare.scheduleId) === flight.id).map((fare) => mapFare(fare, flight));
      const fares = cabinClass ? all.filter((fare) => fare.cabinClass === cabinClass) : all;
      // A flight priced only in other cabins doesn't match a cabin search; a schedule with no fares at all still shows.
      if (cabinClass && all.length && !fares.length) continue;
      const cheapest = fares.filter((fare) => fare.bookable).reduce((best, fare) => (!best || fare.price < best.price ? fare : best), null);
      results.push({ ...flight, fares, lowestFare: cheapest ? { id: cheapest.id, price: cheapest.price, currency: cheapest.currency } : null });
    }
    const eligible = results.filter(
      (flight) => flight.lowestFare && hasCapacity(flight.seatsAvailable, seatsNeeded),
    );
    return rankFlightTimes(eligible, departureTime);
  },

  /**
   * One flight + fare on a date for checkout and booking, or null when the flight no longer runs, has left,
   * or the fare is not bookable. With `lock`, the schedule row is locked first (see Booking.create).
   */
  async offer({ flightId, fareId, date, seatsNeeded = 1 }, connection = pool, { lock = false } = {}) {
    if (lock) await connection.execute("SELECT id FROM flight_schedules WHERE id = ? FOR UPDATE", [flightId]);
    const [rows] = await connection.execute(
      `SELECT ${SCHEDULE_COLUMNS} ${SCHEDULE_FROM} WHERE fs.id = ? AND ${RUNS_ON_DATE} LIMIT 1`,
      [date, flightId],
    );
    if (!rows.length) return null;
    const flight = mapSchedule(rows[0], date);
    if (departed(flight)) return null;
    if (!hasCapacity(flight.seatsAvailable, seatsNeeded)) return null;
    const [fareRow] = await faresFor(connection, [flight.id], date, { fareId });
    if (!fareRow) return null;
    const fare = mapFare(fareRow, flight);
    const map = seatMap(flight.seatRows, flight.seatColumns);
    const taken = map ? await takenSeats(connection, flight.id, date) : [];
    return { ...flight, fare, fareId: fare.id, price: fare.price, currency: fare.currency, cabinClass: fare.cabinClass, seatMap: map, takenSeats: taken };
  },

  async addons() {
    const [rows] = await pool.execute(
      "SELECT id, name, category, description, price, currency FROM flight_addons WHERE status = 'active' ORDER BY sort_order, category, price, id",
    );
    return rows.map((row) => ({ ...row, id: Number(row.id), price: Number(row.price) }));
  },
};

export default Flight;
