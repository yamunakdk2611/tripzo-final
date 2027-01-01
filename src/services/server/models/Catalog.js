import pool from "../db.js";
import HttpError from "../utils/HttpError.js";

/*
 * Simple inventory tables managed from the admin panel. Each entity lists its fields once; the same
 * definition validates input, builds parameterised SQL and maps rows back to camelCase.
 */

const text = (column, max, options = {}) => ({ column, kind: "text", max, ...options });
const int = (column, min, max, options = {}) => ({ column, kind: "int", min, max, ...options });
const money = (column, options = {}) => ({ column, kind: "decimal", min: 0, max: 100000000, ...options });
const choice = (column, values, fallback) => ({ column, kind: "enum", values, fallback });
const ref = (column, table, label, options = {}) => ({ column, kind: "ref", table, label, ...options });
const currency = { column: "currency", kind: "currency" };
const status = choice("status", ["active", "inactive"], "active");
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const ENTITIES = {
  "flight-addons": {
    table: "flight_addons",
    label: "Flight extra",
    fields: {
      name: text("name", 120, { required: true }),
      category: choice("category", ["baggage", "meal", "other"], "other"),
      description: text("description", 255),
      price: money("price", { required: true }),
      currency,
      sortOrder: int("sort_order", -1000, 1000, { fallback: 0 }),
      status,
    },
    list: "SELECT id, name, category, description, price, currency, sort_order AS sortOrder, status FROM flight_addons ORDER BY sort_order, id",
  },

  "taxi-vehicles": {
    table: "taxi_vehicle_types",
    label: "Vehicle type",
    usedBy: [["taxi_bookings", "vehicle_type_id"], ["taxi_drivers", "vehicle_type_id"]],
    fields: {
      name: text("name", 100, { required: true }),
      description: text("description", 255),
      imageUrl: text("image_url", 1000, { url: true }),
      passengerCapacity: int("passenger_capacity", 1, 20, { required: true }),
      luggageCapacity: int("luggage_capacity", 0, 20, { fallback: 0 }),
      baseFare: money("base_fare", { fallback: 0 }),
      perKmRate: money("per_km_rate", { fallback: 0 }),
      perMinuteRate: money("per_minute_rate", { fallback: 0 }),
      typicalEtaMinutes: int("typical_eta_minutes", 1, 600),
      currency,
      sortOrder: int("sort_order", -1000, 1000, { fallback: 0 }),
      status,
    },
    list: `SELECT id, name, description, image_url AS imageUrl, passenger_capacity AS passengerCapacity,
                  luggage_capacity AS luggageCapacity, base_fare AS baseFare, per_km_rate AS perKmRate,
                  per_minute_rate AS perMinuteRate, typical_eta_minutes AS typicalEtaMinutes, currency,
                  sort_order AS sortOrder, status
           FROM taxi_vehicle_types ORDER BY sort_order, id`,
  },

  "bus-operators": {
    table: "bus_operators",
    label: "Bus operator",
    fields: {
      name: text("name", 150, { required: true }),
      phone: text("phone", 30, { phone: true }),
      email: text("email", 254, { email: true }),
      logoUrl: text("logo_url", 1000, { url: true }),
      luggagePolicy: text("luggage_policy", 500),
      cancellationPolicy: text("cancellation_policy", 1000),
      status,
    },
    list: `SELECT id, name, phone, email, logo_url AS logoUrl, luggage_policy AS luggagePolicy,
                  cancellation_policy AS cancellationPolicy, status
           FROM bus_operators ORDER BY name`,
  },

  buses: {
    table: "buses",
    label: "Bus",
    fields: {
      operatorId: ref("operator_id", "bus_operators", "operator", { required: true }),
      busNumber: text("bus_number", 30, { required: true }),
      vehicleCategory: choice("vehicle_category", ["bus", "jeep"], "bus"),
      busType: text("bus_type", 60, { required: true }),
      seatRows: int("seat_rows", 1, 30, { required: true }),
      seatsLeft: int("seats_left", 0, 3, { fallback: 2 }),
      seatsRight: int("seats_right", 0, 3, { fallback: 2 }),
      backRowSeats: int("back_row_seats", 0, 6, { fallback: 0 }),
      amenities: text("amenities", 500),
      status,
    },
    validate(values) {
      if (values.seats_left + values.seats_right < 1) throw new HttpError(400, "A row needs at least one seat.");
    },
    list: `SELECT b.id, b.operator_id AS operatorId, o.name AS operator, b.bus_number AS busNumber, b.vehicle_category AS vehicleCategory,
                  b.bus_type AS busType, b.seat_rows AS seatRows, b.seats_left AS seatsLeft, b.seats_right AS seatsRight,
                  b.back_row_seats AS backRowSeats, b.seat_rows * (b.seats_left + b.seats_right) + b.back_row_seats AS totalSeats,
                  b.amenities, b.status
           FROM buses b JOIN bus_operators o ON o.id = b.operator_id ORDER BY o.name, b.bus_number`,
  },

  "bus-routes": {
    table: "bus_routes",
    label: "Bus route",
    fields: {
      originCity: text("origin_city", 100, { required: true }),
      destinationCity: text("destination_city", 100, { required: true }),
      boardingPoint: text("boarding_point", 180),
      droppingPoint: text("dropping_point", 180),
      distanceKm: { column: "distance_km", kind: "decimal", min: 0, max: 10000 },
      status,
    },
    validate(values) {
      if (values.origin_city.toLowerCase() === values.destination_city.toLowerCase()) throw new HttpError(400, "Origin and destination must differ.");
    },
    list: `SELECT id, origin_city AS originCity, destination_city AS destinationCity, boarding_point AS boardingPoint,
                  dropping_point AS droppingPoint, distance_km AS distanceKm, status
           FROM bus_routes ORDER BY origin_city, destination_city`,
  },

  "bus-stops": {
    table: "bus_route_stops",
    label: "Route stop",
    fields: {
      routeId: ref("route_id", "bus_routes", "route", { required: true }),
      stopOrder: int("stop_order", 1, 200, { required: true }),
      stopName: text("stop_name", 180, { required: true }),
      stopType: choice("stop_type", ["boarding", "dropping", "both", "rest"], "both"),
      minutesFromDeparture: int("minutes_from_departure", 0, 4320),
      status,
    },
    list: `SELECT st.id, st.route_id AS routeId, CONCAT(r.origin_city, ' → ', r.destination_city) AS route,
                  st.stop_order AS stopOrder, st.stop_name AS stopName, st.stop_type AS stopType,
                  st.minutes_from_departure AS minutesFromDeparture, st.status
           FROM bus_route_stops st JOIN bus_routes r ON r.id = st.route_id
           ORDER BY r.origin_city, r.destination_city, st.stop_order`,
  },

  destinations: {
    table: "destinations",
    label: "Destination",
    fields: {
      slug: text("slug", 80, { required: true, slug: true }),
      name: text("name", 120, { required: true }),
      region: text("region", 120),
      summary: text("summary", 600, { required: true }),
      sourceUrl: text("source_url", 1000, { url: true }),
      bestTime: text("best_time", 160),
      hotelCity: text("hotel_city", 100),
      busCity: text("bus_city", 100),
      airportCode: text("airport_code", 3, { iata: true }),
      imageUrl: text("image_url", 1000, { url: true, localPath: true }),
      imageAlt: text("image_alt", 255),
      imageCredit: text("image_credit", 255),
      imageSourceUrl: text("image_source_url", 1000, { url: true }),
      isFeatured: int("is_featured", 0, 1, { fallback: 0 }),
      sortOrder: int("sort_order", -100000, 100000, { fallback: 0 }),
      status,
    },
    list: `SELECT id, slug, name, region, summary, source_url AS sourceUrl, best_time AS bestTime, hotel_city AS hotelCity, bus_city AS busCity,
                  airport_code AS airportCode, image_url AS imageUrl, image_alt AS imageAlt, image_credit AS imageCredit,
                  image_source_url AS imageSourceUrl, is_featured AS isFeatured, sort_order AS sortOrder, status
           FROM destinations ORDER BY sort_order, name`,
  },

  "bus-schedules": {
    table: "bus_schedules",
    label: "Bus schedule",
    statusColumn: "schedule_status",
    inactiveValue: "cancelled",
    fields: {
      routeId: ref("route_id", "bus_routes", "route", { required: true }),
      busId: ref("bus_id", "buses", "bus", { required: true }),
      departureAt: { column: "departure_at", kind: "datetime", required: true },
      arrivalAt: { column: "arrival_at", kind: "datetime", required: true },
      operatingDays: { column: "operating_days", kind: "days", fallback: JSON.stringify(WEEKDAYS) },
      effectiveUntil: { column: "effective_until", kind: "date" },
      fare: money("fare", { required: true }),
      currency,
      reservedSeats: { column: "reserved_seats", kind: "seats" },
      scheduleStatus: choice("schedule_status", ["scheduled", "cancelled", "completed"], "scheduled"),
    },
    validate(values) {
      if (values.arrival_at <= values.departure_at) throw new HttpError(400, "Arrival must be after departure.");
      if (values.effective_until && values.effective_until < values.departure_at.slice(0, 10)) {
        throw new HttpError(400, "The recurring service end date must be on or after its first departure.");
      }
    },
    list: `SELECT s.id, s.route_id AS routeId, s.bus_id AS busId, CONCAT(r.origin_city, ' → ', r.destination_city) AS route,
                  CONCAT(o.name, ' · ', b.bus_number) AS bus, DATE_FORMAT(s.departure_at, '%Y-%m-%dT%H:%i') AS departureAt,
                  DATE_FORMAT(s.arrival_at, '%Y-%m-%dT%H:%i') AS arrivalAt, s.fare, s.currency,
                  s.operating_days AS operatingDays, DATE_FORMAT(s.effective_until, '%Y-%m-%d') AS effectiveUntil,
                  s.reserved_seats AS reservedSeats, s.schedule_status AS scheduleStatus,
                  (SELECT COALESCE(SUM(bk.seat_count), 0) FROM bus_bookings bk
                   WHERE bk.schedule_id = s.id AND (bk.status IN ('CONFIRMED','COMPLETED') OR
                     (bk.status = 'PENDING' AND bk.payment_status = 'PENDING' AND bk.created_at >= NOW() - INTERVAL 30 MINUTE
                       AND NOT EXISTS (SELECT 1 FROM service_payments sp WHERE sp.booking_type = 'bus' AND sp.booking_id = bk.id
                         AND sp.payment_status IN ('FAILED','CANCELLED'))))) AS seatsSold
           FROM bus_schedules s JOIN bus_routes r ON r.id = s.route_id JOIN buses b ON b.id = s.bus_id
           JOIN bus_operators o ON o.id = b.operator_id ORDER BY s.departure_at DESC LIMIT 500`,
  },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

function humanName(key) {
  return key.replace(/([A-Z])/g, " $1").toLowerCase();
}

async function parseField(key, spec, raw) {
  const empty = raw === undefined || raw === null || raw === "";
  if (empty) {
    if (spec.required) throw new HttpError(400, `Enter the ${humanName(key)}.`);
    if (spec.kind === "currency") return "NPR";
    if (spec.kind === "enum") return spec.fallback;
    return spec.fallback ?? null;
  }
  switch (spec.kind) {
    case "text": {
      const value = String(raw).trim();
      if (value.length > spec.max) throw new HttpError(400, `The ${humanName(key)} must be ${spec.max} characters or fewer.`);
      if (spec.email && !EMAIL.test(value)) throw new HttpError(400, "Enter a valid email address.");
      if (spec.phone && !PHONE.test(value)) throw new HttpError(400, "Enter a valid phone number.");
      if (spec.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) throw new HttpError(400, "Use lowercase letters, numbers and hyphens for the slug.");
      if (spec.iata && !/^[A-Z]{3}$/.test(value)) throw new HttpError(400, "Use a three-letter airport code, e.g. PKR.");
      if (spec.url && !(spec.localPath && /^\/images\/[\w./-]+$/.test(value) && !value.includes(".."))) {
        let url;
        try {
          url = new URL(value);
        } catch {
          throw new HttpError(400, `The ${humanName(key)} must be a valid URL.`);
        }
        if (!["http:", "https:"].includes(url.protocol)) throw new HttpError(400, "Use an HTTP or HTTPS address.");
      }
      if (spec.required && !value) throw new HttpError(400, `Enter the ${humanName(key)}.`);
      return value || null;
    }
    case "int":
    case "ref": {
      const value = Number(raw);
      const min = spec.kind === "ref" ? 1 : spec.min;
      const max = spec.kind === "ref" ? Number.MAX_SAFE_INTEGER : spec.max;
      if (!Number.isSafeInteger(value) || value < min || value > max) {
        throw new HttpError(400, spec.kind === "ref" ? `Choose a ${spec.label}.` : `The ${humanName(key)} must be a whole number from ${min} to ${max}.`);
      }
      if (spec.kind === "ref") {
        const [rows] = await pool.execute(`SELECT id FROM ${spec.table} WHERE id = ? LIMIT 1`, [value]);
        if (!rows.length) throw new HttpError(400, `That ${spec.label} no longer exists.`);
      }
      return value;
    }
    case "decimal": {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < spec.min || value > spec.max) throw new HttpError(400, `Enter a valid ${humanName(key)}.`);
      return Math.round(value * 100) / 100;
    }
    case "enum": {
      const value = String(raw);
      if (!spec.values.includes(value)) throw new HttpError(400, `Choose a valid ${humanName(key)}.`);
      return value;
    }
    case "currency": {
      const value = String(raw).trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(value)) throw new HttpError(400, "Currency must be a three-letter code.");
      return value;
    }
    case "datetime": {
      const value = String(raw).trim();
      const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2})?$/.exec(value);
      const date = match ? new Date(`${match[1]}T${match[2]}:00Z`) : null;
      if (!match || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 16) !== `${match[1]}T${match[2]}`) {
        throw new HttpError(400, `Enter a valid ${humanName(key)}.`);
      }
      return `${match[1]} ${match[2]}:00`;
    }
    case "date": {
      const value = String(raw).trim();
      const date = new Date(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new HttpError(400, `Enter a valid ${humanName(key)}.`);
      }
      return value;
    }
    case "days": {
      if (!Array.isArray(raw)) throw new HttpError(400, `Choose valid ${humanName(key)}.`);
      const days = [...new Set(raw.map(String))];
      if (days.some((day) => !WEEKDAYS.includes(day))) throw new HttpError(400, `Choose valid ${humanName(key)}.`);
      return JSON.stringify(days.length ? days : WEEKDAYS);
    }
    case "seats": {
      const seats = [...new Set(String(raw).toUpperCase().split(/[\s,]+/).filter(Boolean))];
      if (seats.some((seat) => !/^\d{1,2}[A-F]$/.test(seat))) throw new HttpError(400, "List seats like 1A, 1B, 2C.");
      return seats.length ? JSON.stringify(seats) : null;
    }
    default:
      throw new Error(`Unknown field kind ${spec.kind}`);
  }
}

function entity(name) {
  const definition = ENTITIES[name];
  if (!definition) throw new HttpError(404, "Unknown admin section.");
  return definition;
}

function mapRow(row) {
  const mapped = { ...row };
  for (const [key, value] of Object.entries(mapped)) {
    if (typeof value === "string" && /^-?\d+\.\d{2}$/.test(value)) mapped[key] = Number(value);
  }
  if (Array.isArray(mapped.reservedSeats)) mapped.reservedSeats = mapped.reservedSeats.join(", ");
  if (typeof mapped.operatingDays === "string") {
    try {
      mapped.operatingDays = JSON.parse(mapped.operatingDays);
    } catch {
      mapped.operatingDays = [];
    }
  }
  return mapped;
}

const Catalog = {
  label: (name) => entity(name).label,

  async list(name) {
    const [rows] = await pool.query(entity(name).list);
    return rows.map(mapRow);
  },

  /**
   * Validates and saves a record. `scope` limits an update to rows the caller owns (the provider portal passes
   * an SQL condition on the entity's own columns with its parameters); a row outside the scope is "not found".
   */
  async save(name, input = {}, id = null, scope = null) {
    const definition = entity(name);
    const values = {};
    for (const [key, spec] of Object.entries(definition.fields)) values[spec.column] = await parseField(key, spec, input[key]);
    if (definition.validate) definition.validate(values);
    const columns = Object.keys(values);
    try {
      if (id) {
        const [result] = await pool.execute(
          `UPDATE ${definition.table} SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE id = ?${scope ? ` AND ${scope.condition}` : ""}`,
          [...columns.map((column) => values[column]), id, ...(scope?.params || [])],
        );
        if (!result.affectedRows) throw new HttpError(404, `${definition.label} not found.`);
        return id;
      }
      const [result] = await pool.execute(
        `INSERT INTO ${definition.table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
        columns.map((column) => values[column]),
      );
      return result.insertId;
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, `Another ${definition.label.toLowerCase()} already uses those details.`);
      if (error.code === "ER_CHECK_CONSTRAINT_VIOLATED") throw new HttpError(400, `Those ${definition.label.toLowerCase()} details aren’t allowed.`);
      throw error;
    }
  },

  /**
   * Records are deactivated, not deleted, so bookings that reference them keep their history. An entity that
   * lists `usedBy` is deleted when none of those tables refer to the record.
   */
  async deactivate(name, id, scope = null) {
    const definition = entity(name);
    if (definition.usedBy) {
      const unused = definition.usedBy.map(([table, key]) => `NOT EXISTS (SELECT 1 FROM ${table} u WHERE u.${key} = ${definition.table}.id)`).join(" AND ");
      const [removed] = await pool.execute(`DELETE FROM ${definition.table} WHERE id = ? AND ${unused}`, [id]);
      if (removed.affectedRows) return "deleted";
    }
    const column = definition.statusColumn || "status";
    const value = definition.inactiveValue || "inactive";
    const [result] = await pool.execute(
      `UPDATE ${definition.table} SET ${column} = ? WHERE id = ? AND ${column} <> ?${scope ? ` AND ${scope.condition}` : ""}`,
      [value, id, value, ...(scope?.params || [])],
    );
    if (!result.affectedRows) throw new HttpError(404, `${definition.label} not found or already inactive.`);
    return "deactivated";
  },
};

export default Catalog;
