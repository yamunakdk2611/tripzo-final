import { createHash, randomBytes } from "node:crypto";

import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Driver from "../models/Driver.js";
import Notification from "../models/Notification.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import Settings from "../models/Settings.js";
import TaxiBooking, { CUSTOMER_CANCELLABLE, DRIVER_ON_RIDE, VEHICLE_COLUMNS, mapVehicle, meteredFare, quoteFare } from "../models/TaxiBooking.js";
import { drivingRoute, insideServiceArea } from "./maps.js";
import { cancelPendingPayments, openRefundRequest } from "./refunds.js";
import { openSystemTicket } from "./support.js";
import { field, parse, z } from "../utils/validate.js";
import { isIsoDate, nepalDateTime } from "../../../lib/format.js";
import { priceTotals, roundMoney } from "../../../lib/pricing.js";

/*
 * Taxi ride lifecycle and automatic driver matching.
 *
 *   REQUESTED ──(cash, or online payment succeeded; pickup time near)──▶ SEARCHING_DRIVER
 *   SEARCHING_DRIVER ──(nearest free online driver of the right vehicle type)──▶ DRIVER_ASSIGNED (offer)
 *   DRIVER_ASSIGNED ──accept──▶ ACCEPTED ─▶ DRIVER_ARRIVING ─▶ ARRIVED ─▶ IN_PROGRESS ─▶ COMPLETED
 *   DRIVER_ASSIGNED ──reject / offer expires──▶ SEARCHING_DRIVER (next driver; a driver is offered a ride once)
 *   SEARCHING_DRIVER ──(search time used up)──▶ NO_DRIVER_FOUND ──(customer retries / admin assigns)──▶ …
 *   Customers cancel until the trip starts; drivers can hand back an accepted ride or report a no-show.
 *
 * Work that depends on time passing (expired offers, timed-out searches, scheduled rides becoming due) is done
 * whenever a customer, driver or the dispatch desk looks at rides, so no background worker is needed.
 *
 * Locking: a transaction always locks the ride row first and the driver row second. Claiming a driver is a
 * conditional UPDATE (… WHERE current_booking_id IS NULL), backed by a unique index on current_booking_id, so one
 * driver can never hold two rides and one ride can never be offered to two drivers at once.
 */

const RIDE_REFERENCE = /^TAX-[A-F0-9]{24}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NO_SHOW_WAIT_MINUTES = 5;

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

async function logEvent(connection, bookingId, status, actorType, actorId = null, note = null) {
  await connection.execute(
    "INSERT INTO taxi_ride_events (booking_id, status, actor_type, actor_id, note) VALUES (?, ?, ?, ?, ?)",
    [bookingId, status, actorType, actorId, note ? String(note).slice(0, 500) : null],
  );
}

const rideLink = (reference) => `/taxi/booking/${reference}`;

/* ---------- Quotes ---------- */

const pointSchema = z.object({
  lat: field.latitude,
  lng: field.longitude,
  label: field.optionalText("The address", 255),
});

const quoteSchema = z.object({
  routeId: z.coerce.number().int().positive().optional(),
  pickup: pointSchema.optional(),
  dropoff: pointSchema.optional(),
});

async function activeVehicles(connection = pool) {
  const [rows] = await connection.execute(`SELECT ${VEHICLE_COLUMNS} FROM taxi_vehicle_types WHERE status = 'active' ORDER BY sort_order, base_fare, id`);
  return rows.map(mapVehicle);
}

/** Free, approved, online drivers near a point, per vehicle type (shown so customers know their chances). */
async function nearbyDriverCounts(pickup, ops) {
  const [rows] = await pool.query(
    `SELECT d.vehicle_type_id AS vehicleTypeId, COUNT(*) AS drivers FROM (
       SELECT d.vehicle_type_id, ${distanceSql("d")} AS distanceKm
       FROM taxi_drivers d JOIN users u ON u.id = d.user_id AND u.account_status = 'active'
       WHERE d.status = 'active' AND d.approval_status = 'approved' AND d.availability = 'online'
         AND d.current_booking_id IS NULL AND d.current_lat IS NOT NULL
         AND d.location_updated_at >= NOW() - INTERVAL ? MINUTE
     ) AS d WHERE d.distanceKm <= ? GROUP BY d.vehicle_type_id`,
    [pickup.lat, pickup.lat, pickup.lng, ops["taxi.locationFreshMinutes"], ops["taxi.matchRadiusKm"]],
  );
  return new Map(rows.map((row) => [Number(row.vehicleTypeId), Number(row.drivers)]));
}

/** Great-circle distance from a driver's last location to (?, ?, ?) = (lat, lat, lng). Ranking only. */
function distanceSql(alias) {
  return `(6371 * 2 * ASIN(SQRT(POWER(SIN(RADIANS(${alias}.current_lat - ?) / 2), 2)
          + COS(RADIANS(?)) * COS(RADIANS(${alias}.current_lat)) * POWER(SIN(RADIANS(${alias}.current_lng - ?) / 2), 2))))`;
}

/**
 * Prices every active vehicle type for a trip. A fixed route uses its stored fare and locations; any other trip
 * uses the routing service's driving distance and time with each vehicle type's base, per-km and per-minute rates.
 */
export async function quoteRide(input) {
  const data = parse(quoteSchema, input);
  const [vehicles, ops, pricing] = await Promise.all([activeVehicles(), Settings.operations(), Settings.servicePricing("taxi")]);
  if (!vehicles.length) throw new HttpError(409, "Taxi booking isn’t available yet: no vehicle types have been set up.");

  let trip;
  if (data.routeId) {
    const route = await TaxiBooking.route(data.routeId);
    if (!route) throw new HttpError(404, "This taxi route is no longer available.");
    if (!route.pickup || !route.dropoff) {
      throw new HttpError(409, "This route has no map locations yet, so a driver can’t be matched. Choose the places on the map instead.");
    }
    let polyline = null;
    try {
      polyline = (await drivingRoute(route.pickup, route.dropoff)).polyline;
    } catch {
      // The fixed fare doesn't depend on the routing service; without it the map just shows no line.
    }
    trip = {
      rideType: "route",
      route,
      pickup: { ...route.pickup, label: route.pickupLocation },
      dropoff: { ...route.dropoff, label: route.destination },
      distanceKm: route.estimatedDistanceKm,
      minutes: route.estimatedMinutes,
      polyline,
    };
  } else {
    if (!data.pickup || !data.dropoff) throw new HttpError(400, "Choose a pickup and a drop-off location.");
    for (const place of [data.pickup, data.dropoff]) {
      if (!insideServiceArea(place)) throw new HttpError(422, "Tripzo taxis operate in Nepal only. Choose places in Nepal.");
    }
    const route = await drivingRoute(data.pickup, data.dropoff);
    if (route.distanceKm < 0.3) throw new HttpError(422, "The pickup and drop-off are too close together for a taxi ride.");
    if (route.distanceKm > 600) throw new HttpError(422, "That trip is too long for a taxi. Try a bus or a flight instead.");
    trip = {
      rideType: "on_demand",
      route: null,
      pickup: { lat: data.pickup.lat, lng: data.pickup.lng, label: data.pickup.label || "Pinned pickup location" },
      dropoff: { lat: data.dropoff.lat, lng: data.dropoff.lng, label: data.dropoff.label || "Pinned drop-off location" },
      distanceKm: route.distanceKm,
      minutes: route.minutes,
      polyline: route.polyline,
    };
  }

  const nearby = await nearbyDriverCounts(trip.pickup, ops);
  const options = vehicles
    .filter((vehicle) => !trip.route || vehicle.currency === trip.route.currency)
    .map((vehicle) => {
      const fare = trip.route ? quoteFare(trip.route, vehicle) : meteredFare(vehicle, trip);
      const totals = priceTotals(fare.subtotal, pricing);
      return {
        vehicleTypeId: vehicle.id,
        name: vehicle.name,
        description: vehicle.description,
        imageUrl: vehicle.imageUrl,
        passengerCapacity: trip.route ? Math.min(vehicle.passengerCapacity, trip.route.maxPassengers) : vehicle.passengerCapacity,
        luggageCapacity: vehicle.luggageCapacity,
        typicalEtaMinutes: vehicle.typicalEtaMinutes,
        currency: vehicle.currency,
        baseFare: fare.baseFare,
        distanceFare: fare.distanceFare,
        ...totals,
        driversNearby: nearby.get(vehicle.id) || 0,
      };
    });
  return {
    rideType: trip.rideType,
    routeId: trip.route?.id || null,
    pickup: trip.pickup,
    dropoff: trip.dropoff,
    distanceKm: trip.distanceKm,
    minutes: trip.minutes,
    polyline: trip.polyline,
    searchRadiusKm: ops["taxi.matchRadiusKm"],
    options,
  };
}

/* ---------- Requesting a ride ---------- */

const requestSchema = quoteSchema.extend({
  vehicleTypeId: field.id,
  passengers: z.coerce.number({ error: "Enter the number of passengers." }).int().min(1, "At least one passenger.").max(20, "At most 20 passengers."),
  when: z.enum(["now", "later"], { error: "Choose now or a later pickup time." }).default("now"),
  pickupDate: z.string().optional(),
  pickupTime: z.string().optional(),
  paymentMethod: z.enum(["cash", "online"], { error: "Choose cash or online payment." }),
  contactPhone: field.phone,
  pickupNote: field.optionalText("The pickup note", 500),
});

function requestHash(data) {
  const stable = JSON.stringify({ ...data, pickup: data.pickup && { lat: data.pickup.lat, lng: data.pickup.lng }, dropoff: data.dropoff && { lat: data.dropoff.lat, lng: data.dropoff.lng } });
  return createHash("sha256").update(stable).digest("hex");
}

/** "YYYY-MM-DD HH:MM:SS" of the pickup, in Nepal time. */
function pickupMoment(data) {
  if (data.when === "now") {
    const now = nepalDateTime();
    return { date: now.slice(0, 10), time: now.slice(11, 19) };
  }
  const date = String(data.pickupDate || "");
  const time = String(data.pickupTime || "");
  if (!isIsoDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, "Enter a valid pickup date and time.");
  const moment = `${date} ${time}:00`;
  if (moment < nepalDateTime(15)) throw new HttpError(400, "A scheduled pickup must be at least 15 minutes from now. Choose “Now” for an immediate ride.");
  if (moment > nepalDateTime(30 * 24 * 60)) throw new HttpError(400, "Rides can be booked at most 30 days ahead.");
  return { date, time: `${time}:00` };
}

export async function requestRide(input, customer, idempotencyKey) {
  const data = parse(requestSchema, input);
  if (idempotencyKey && !UUID.test(idempotencyKey)) throw new HttpError(400, "Invalid Idempotency-Key header.");
  const hash = requestHash(data);

  if (idempotencyKey) {
    const [existing] = await pool.execute(
      "SELECT booking_reference AS reference, request_hash AS requestHash, user_id AS userId FROM taxi_bookings WHERE idempotency_key = ? LIMIT 1",
      [idempotencyKey],
    );
    if (existing.length) {
      if (existing[0].requestHash !== hash || Number(existing[0].userId) !== customer.id) {
        throw new HttpError(409, "This request key was already used for a different ride.");
      }
      return { ...(await TaxiBooking.getByReference(existing[0].reference)), duplicate: true };
    }
  }

  const quote = await quoteRide(data);
  const option = quote.options.find((item) => item.vehicleTypeId === data.vehicleTypeId);
  if (!option) throw new HttpError(400, "Choose one of the available vehicle types.");
  if (data.passengers > option.passengerCapacity) throw new HttpError(400, `${option.name} carries up to ${option.passengerCapacity} passengers.`);
  if (!(option.total > 0)) throw new HttpError(409, "This vehicle type has no fare set yet. Choose another.");
  const pickup = pickupMoment(data);
  const ops = await Settings.operations();
  const reference = `TAX-${randomBytes(12).toString("hex").toUpperCase()}`;

  const bookingId = await inTransaction(async (connection) => {
    // One ride at a time: lock the customer's account row so two quick requests can't both pass this check.
    await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [customer.id]);
    if (data.when === "now") {
      const [open] = await connection.execute(
        `SELECT booking_reference AS reference FROM taxi_bookings
         WHERE user_id = ? AND (status IN ('SEARCHING_DRIVER','DRIVER_ASSIGNED','ACCEPTED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
                                OR (status = 'REQUESTED' AND CONCAT(pickup_date, ' ', pickup_time) <= ?))
         LIMIT 1`,
        [customer.id, nepalDateTime(60)],
      );
      if (open.length) throw new HttpError(409, `You already have an active ride (${open[0].reference}). Finish or cancel it first.`);
    }
    const [[{ scheduled }]] = await connection.execute(
      "SELECT COUNT(*) AS scheduled FROM taxi_bookings WHERE user_id = ? AND status = 'REQUESTED'",
      [customer.id],
    );
    if (Number(scheduled) >= 5) throw new HttpError(409, "You can have at most 5 upcoming ride requests. Cancel one first.");

    const dispatchNow = data.paymentMethod === "cash" && `${pickup.date} ${pickup.time}` <= nepalDateTime(ops["taxi.scheduleLeadMinutes"]);
    const [result] = await connection.execute(
      `INSERT INTO taxi_bookings (
         route_id, ride_type, vehicle_type_id, vehicle_type_name, customer_name, customer_phone, customer_email,
         pickup_location, destination, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, route_polyline,
         pickup_date, pickup_time, pickup_note, passengers, base_fare, distance_fare, discount_amount, tax_amount,
         service_fee, fare, currency, distance_km, estimated_minutes, booking_reference, payment_method, payment_status,
         status, dispatch_started_at, user_id, idempotency_key, request_hash
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ${dispatchNow ? "NOW()" : "NULL"}, ?, ?, ?)`,
      [
        quote.routeId, quote.rideType, option.vehicleTypeId, option.name, customer.fullName, data.contactPhone, customer.email,
        quote.pickup.label.slice(0, 255), quote.dropoff.label.slice(0, 255), quote.pickup.lat, quote.pickup.lng, quote.dropoff.lat,
        quote.dropoff.lng, quote.polyline, pickup.date, pickup.time, data.pickupNote, data.passengers, option.baseFare,
        option.distanceFare, option.discount, option.tax, option.serviceFee, option.total, option.currency, quote.distanceKm,
        quote.minutes, reference, data.paymentMethod, dispatchNow ? "SEARCHING_DRIVER" : "REQUESTED", customer.id,
        idempotencyKey || null, hash,
      ],
    );
    const id = result.insertId;
    await logEvent(connection, id, "REQUESTED", "customer", customer.id, data.when === "later" ? `Scheduled for ${pickup.date} ${pickup.time.slice(0, 5)}` : null);
    if (dispatchNow) await logEvent(connection, id, "SEARCHING_DRIVER", "system", null, "Looking for the nearest available driver");
    return id;
  }).catch(async (error) => {
    if (error.code === "ER_DUP_ENTRY" && idempotencyKey) {
      const [rows] = await pool.execute("SELECT booking_reference AS reference FROM taxi_bookings WHERE idempotency_key = ? LIMIT 1", [idempotencyKey]);
      if (rows.length) return null;
    }
    throw error;
  });

  if (bookingId) await advanceRide(bookingId).catch((error) => console.error("Taxi matching failed", { code: error.code || error.message }));
  const reload = bookingId ? reference : (await pool.execute("SELECT booking_reference AS reference FROM taxi_bookings WHERE idempotency_key = ?", [idempotencyKey]))[0][0].reference;
  return { ...(await TaxiBooking.getByReference(reload)), duplicate: !bookingId };
}

/* ---------- Matching ---------- */

async function lockRide(connection, where, value, ops) {
  const [rows] = await connection.execute(
    `SELECT t.id, t.booking_reference AS reference, t.user_id AS userId, t.status, t.driver_id AS driverId,
            t.vehicle_type_id AS vehicleTypeId, t.payment_method AS paymentMethod, t.payment_status AS paymentStatus,
            t.fare, t.currency, t.pickup_location AS pickupLocation, t.destination,
            CONCAT(t.pickup_date, ' ', t.pickup_time) AS pickupAt,
            COALESCE(t.pickup_lat, r.pickup_lat) AS pickupLat, COALESCE(t.pickup_lng, r.pickup_lng) AS pickupLng,
            t.offer_expires_at IS NOT NULL AND t.offer_expires_at <= NOW() AS offerExpired,
            t.dispatch_started_at IS NOT NULL AND t.dispatch_started_at <= NOW() - INTERVAL ? MINUTE AS searchExpired,
            t.arrived_at IS NOT NULL AND t.arrived_at <= NOW() - INTERVAL ${NO_SHOW_WAIT_MINUTES} MINUTE AS noShowAllowed
     FROM taxi_bookings t LEFT JOIN taxi_routes r ON r.id = t.route_id
     WHERE ${where} = ? LIMIT 1 FOR UPDATE`,
    [ops["taxi.searchMinutes"], value],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    userId: row.userId === null ? null : Number(row.userId),
    driverId: row.driverId === null ? null : Number(row.driverId),
    vehicleTypeId: row.vehicleTypeId === null ? null : Number(row.vehicleTypeId),
    fare: Number(row.fare),
    offerExpired: Boolean(Number(row.offerExpired)),
    searchExpired: Boolean(Number(row.searchExpired)),
    noShowAllowed: Boolean(Number(row.noShowAllowed)),
    pickupLat: row.pickupLat === null ? null : Number(row.pickupLat),
    pickupLng: row.pickupLng === null ? null : Number(row.pickupLng),
  };
}

/** Detaches the driver from a ride (offer rejected/expired/withdrawn) and puts the ride back to searching. */
async function returnToSearch(connection, ride, offerStatus, { restartSearch = false } = {}) {
  if (ride.driverId) {
    await connection.execute(
      "UPDATE taxi_ride_offers SET offer_status = ?, responded_at = NOW() WHERE booking_id = ? AND driver_id = ? AND offer_status IN ('offered','accepted')",
      [offerStatus, ride.id, ride.driverId],
    );
    await connection.execute("UPDATE taxi_drivers SET current_booking_id = NULL WHERE id = ? AND current_booking_id = ?", [ride.driverId, ride.id]);
  }
  await connection.execute(
    `UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER', driver_id = NULL, driver_name = NULL, driver_phone = NULL, vehicle_number = NULL,
            driver_lat = NULL, driver_lng = NULL, location_updated_at = NULL, offer_expires_at = NULL, accepted_at = NULL, arrived_at = NULL
            ${restartSearch ? ", dispatch_started_at = NOW()" : ", dispatch_started_at = COALESCE(dispatch_started_at, NOW())"}
     WHERE id = ?`,
    [ride.id],
  );
  ride.status = "SEARCHING_DRIVER";
  ride.driverId = null;
  if (restartSearch) ride.searchExpired = false;
}

/** Releases the ride's driver for good (ride finished or cancelled). */
async function releaseDriver(connection, ride, offerStatus = "withdrawn") {
  if (!ride.driverId) return;
  await connection.execute(
    "UPDATE taxi_ride_offers SET offer_status = ?, responded_at = COALESCE(responded_at, NOW()) WHERE booking_id = ? AND driver_id = ? AND offer_status = 'offered'",
    [offerStatus, ride.id, ride.driverId],
  );
  await connection.execute("UPDATE taxi_drivers SET current_booking_id = NULL WHERE id = ? AND current_booking_id = ?", [ride.driverId, ride.id]);
}

/** Offers the ride to the nearest eligible driver. Returns true when a driver was found. */
async function tryMatch(connection, ride, ops, { onlyDriverId = null, offerSeconds = null } = {}) {
  if (ride.pickupLat === null) return false;
  const params = [ride.pickupLat, ride.pickupLat, ride.pickupLng, ops["taxi.locationFreshMinutes"]];
  let vehicleFilter = "";
  if (ride.vehicleTypeId) {
    vehicleFilter = "AND d.vehicle_type_id = ?";
    params.push(ride.vehicleTypeId);
  }
  // Automatic matching never offers the same ride to a driver twice; the dispatch desk may re-offer it.
  const driverFilter = onlyDriverId ? "AND d.id = ?" : "AND NOT EXISTS (SELECT 1 FROM taxi_ride_offers o WHERE o.booking_id = ? AND o.driver_id = d.id)";
  params.push(onlyDriverId || ride.id);
  params.push(onlyDriverId ? 100000 : ops["taxi.matchRadiusKm"]);
  const [candidates] = await connection.query(
    `SELECT d.id, d.user_id AS userId, ${distanceSql("d")} AS distanceKm
     FROM taxi_drivers d JOIN users u ON u.id = d.user_id AND u.account_status = 'active'
     WHERE d.status = 'active' AND d.approval_status = 'approved' AND d.availability = 'online'
       AND d.current_booking_id IS NULL AND d.current_lat IS NOT NULL
       AND d.location_updated_at >= NOW() - INTERVAL ? MINUTE
       ${vehicleFilter} ${driverFilter}
     HAVING distanceKm <= ?
     ORDER BY distanceKm, d.location_updated_at DESC LIMIT 10`,
    params,
  );

  const seconds = offerSeconds || ops["taxi.offerSeconds"];
  for (const candidate of candidates) {
    const [claimed] = await connection.execute(
      `UPDATE taxi_drivers SET current_booking_id = ?
       WHERE id = ? AND current_booking_id IS NULL AND availability = 'online' AND approval_status = 'approved' AND status = 'active'`,
      [ride.id, candidate.id],
    );
    if (!claimed.affectedRows) continue;
    const distance = Math.round(Number(candidate.distanceKm) * 100) / 100;
    await connection.execute(
      `INSERT INTO taxi_ride_offers (booking_id, driver_id, offer_status, pickup_distance_km, expires_at)
       VALUES (?, ?, 'offered', ?, NOW() + INTERVAL ? SECOND)
       ON DUPLICATE KEY UPDATE offer_status = 'offered', pickup_distance_km = VALUES(pickup_distance_km),
                               offered_at = CURRENT_TIMESTAMP, expires_at = VALUES(expires_at), responded_at = NULL`,
      [ride.id, candidate.id, distance, seconds],
    );
    await connection.execute(
      "UPDATE taxi_bookings SET status = 'DRIVER_ASSIGNED', driver_id = ?, offer_expires_at = NOW() + INTERVAL ? SECOND WHERE id = ?",
      [candidate.id, seconds, ride.id],
    );
    await logEvent(connection, ride.id, "DRIVER_ASSIGNED", onlyDriverId ? "admin" : "system", null, `Offered to a driver ${distance} km from the pickup`);
    await Notification.create(connection, {
      userId: candidate.userId,
      category: "ride_offer",
      title: "New ride request",
      body: `${ride.pickupLocation} → ${ride.destination}. Accept within ${seconds} seconds.`,
      link: "/driver",
    });
    ride.status = "DRIVER_ASSIGNED";
    ride.driverId = Number(candidate.id);
    return true;
  }
  return false;
}

/**
 * Moves one ride forward in time: expires an unanswered offer, starts a scheduled ride's search when its
 * pickup is near, gives up a search that ran out of time, and otherwise offers the ride to the next driver.
 */
export async function advanceRide(bookingId) {
  const ops = await Settings.operations();
  return inTransaction(async (connection) => {
    const ride = await lockRide(connection, "t.id", bookingId, ops);
    if (!ride) return null;

    if (ride.status === "DRIVER_ASSIGNED" && ride.offerExpired) {
      await returnToSearch(connection, ride, "expired");
      await logEvent(connection, ride.id, "SEARCHING_DRIVER", "system", null, "The driver didn’t answer in time; trying the next driver");
    }

    const paidOrCash = ride.paymentMethod !== "online" || ride.paymentStatus === "PAID";
    if (ride.status === "REQUESTED" && paidOrCash && ride.pickupAt <= nepalDateTime(ops["taxi.scheduleLeadMinutes"])) {
      await connection.execute("UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER', dispatch_started_at = NOW() WHERE id = ?", [ride.id]);
      await logEvent(connection, ride.id, "SEARCHING_DRIVER", "system", null, "Looking for the nearest available driver");
      ride.status = "SEARCHING_DRIVER";
      ride.searchExpired = false;
    }

    if (ride.status === "REQUESTED" && ride.paymentMethod === "online" && ride.paymentStatus !== "PAID" && ride.pickupAt < nepalDateTime(-30)) {
      await connection.execute(
        "UPDATE taxi_bookings SET status = 'CANCELLED', cancelled_at = NOW(), cancelled_by = 'system', cancel_reason = 'Not paid before the pickup time' WHERE id = ?",
        [ride.id],
      );
      await cancelPendingPayments(connection, "taxi", ride.id, "Ride cancelled: not paid before the pickup time");
      await logEvent(connection, ride.id, "CANCELLED", "system", null, "Not paid before the pickup time");
      return "CANCELLED";
    }

    if (ride.status === "SEARCHING_DRIVER") {
      if (ride.searchExpired) {
        await connection.execute("UPDATE taxi_bookings SET status = 'NO_DRIVER_FOUND' WHERE id = ?", [ride.id]);
        await logEvent(connection, ride.id, "NO_DRIVER_FOUND", "system", null, "No driver accepted in time");
        await Notification.create(connection, {
          userId: ride.userId,
          category: "ride",
          title: "No driver available yet",
          body: `We couldn’t find a driver for ${ride.reference}. Try again, or cancel the request. Our dispatch desk can also assign one.`,
          link: rideLink(ride.reference),
        });
        return "NO_DRIVER_FOUND";
      }
      await tryMatch(connection, ride, ops);
    }
    return ride.status;
  });
}

let lastSweep = 0;
let sweeping = null;

/** Advances every ride that time may have changed. Runs at most every 5 seconds per server process. */
export async function sweepRides({ force = false } = {}) {
  if (sweeping) return sweeping;
  if (!force && Date.now() - lastSweep < 5000) return undefined;
  lastSweep = Date.now();
  sweeping = (async () => {
    const ops = await Settings.operations();
    const [rows] = await pool.execute(
      `SELECT id FROM taxi_bookings
       WHERE status = 'SEARCHING_DRIVER'
          OR (status = 'DRIVER_ASSIGNED' AND offer_expires_at <= NOW())
          OR (status = 'REQUESTED' AND CONCAT(pickup_date, ' ', pickup_time) <= ?)
       ORDER BY pickup_date, pickup_time, id LIMIT 50`,
      [nepalDateTime(ops["taxi.scheduleLeadMinutes"])],
    );
    for (const { id } of rows) {
      await advanceRide(Number(id)).catch((error) => console.error("Taxi dispatch step failed", { id: Number(id), code: error.code || error.message }));
    }
  })().finally(() => {
    sweeping = null;
  });
  return sweeping;
}

/** Called by checkout, inside its transaction, when an online ride's simulated/sandbox payment succeeds. */
export async function afterRidePaid(connection, bookingId) {
  await connection.execute("UPDATE taxi_bookings SET payment_status = 'PAID' WHERE id = ?", [bookingId]);
  const [rows] = await connection.execute(
    "SELECT status, CONCAT(pickup_date, ' ', pickup_time) AS pickupAt FROM taxi_bookings WHERE id = ?",
    [bookingId],
  );
  const ops = await Settings.operations(connection);
  if (rows[0]?.status === "REQUESTED" && rows[0].pickupAt <= nepalDateTime(ops["taxi.scheduleLeadMinutes"])) {
    await connection.execute("UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER', dispatch_started_at = NOW() WHERE id = ?", [bookingId]);
    await logEvent(connection, bookingId, "SEARCHING_DRIVER", "system", null, "Payment received; looking for the nearest available driver");
  } else if (rows[0]?.status === "PENDING") {
    // A fixed-route booking from before on-demand dispatch existed.
    await connection.execute("UPDATE taxi_bookings SET status = 'CONFIRMED' WHERE id = ?", [bookingId]);
  }
}

/* ---------- Customer actions ---------- */

function rideReference(value) {
  const reference = String(value || "").trim().toUpperCase();
  if (!RIDE_REFERENCE.test(reference)) throw new HttpError(404, "Taxi booking not found.");
  return reference;
}

/** The customer's own ride, after moving it forward in time. Anyone else gets 404. */
export async function customerRide(customerId, referenceValue) {
  const reference = rideReference(referenceValue);
  const owner = await TaxiBooking.ownerId(reference);
  if (owner === undefined || owner !== customerId) throw new HttpError(404, "Taxi booking not found.");
  const [[row]] = await pool.execute("SELECT id FROM taxi_bookings WHERE booking_reference = ?", [reference]);
  await advanceRide(Number(row.id)).catch((error) => console.error("Taxi dispatch step failed", { code: error.code || error.message }));
  return TaxiBooking.getByReference(reference);
}

/** Customer asks to search again after "no driver found". */
export async function retryRide(customerId, referenceValue) {
  const reference = rideReference(referenceValue);
  const ops = await Settings.operations();
  const id = await inTransaction(async (connection) => {
    const ride = await lockRide(connection, "t.booking_reference", reference, ops);
    if (!ride || ride.userId !== customerId) throw new HttpError(404, "Taxi booking not found.");
    if (ride.status !== "NO_DRIVER_FOUND") throw new HttpError(409, "This ride isn’t waiting for a new search.");
    await connection.execute("UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER', dispatch_started_at = NOW() WHERE id = ?", [ride.id]);
    await logEvent(connection, ride.id, "SEARCHING_DRIVER", "customer", customerId, "Search restarted by the customer");
    return ride.id;
  });
  await advanceRide(id).catch(() => {});
  return TaxiBooking.getByReference(reference);
}

/** Cancels a ride for its customer. A paid online ride opens a full refund request. */
export async function cancelRideForCustomer(customerId, referenceValue, reasonValue) {
  const reference = rideReference(referenceValue);
  const reason = String(reasonValue || "").trim().slice(0, 255) || "Cancelled by the customer";
  const ops = await Settings.operations();
  await inTransaction(async (connection) => {
    const ride = await lockRide(connection, "t.booking_reference", reference, ops);
    if (!ride || ride.userId !== customerId) throw new HttpError(404, "Taxi booking not found.");
    if (!CUSTOMER_CANCELLABLE.includes(ride.status)) {
      throw new HttpError(409, ride.status === "IN_PROGRESS" ? "The trip has already started and can’t be cancelled." : "This ride can no longer be cancelled.");
    }
    await finishCancellation(connection, ride, { by: "customer", actorId: customerId, reason });
  });
  return TaxiBooking.getByReference(reference);
}

async function finishCancellation(connection, ride, { by, actorId, reason, refund = true }) {
  const driverUser = ride.driverId ? (await Driver.byId(ride.driverId, connection))?.userId : null;
  await releaseDriver(connection, ride, "withdrawn");
  await connection.execute(
    "UPDATE taxi_bookings SET status = 'CANCELLED', cancelled_at = NOW(), cancelled_by = ?, cancel_reason = ?, offer_expires_at = NULL WHERE id = ?",
    [by, reason.slice(0, 255), ride.id],
  );
  await logEvent(connection, ride.id, "CANCELLED", by, actorId, reason);
  if (ride.paymentStatus === "PAID" && ride.paymentMethod === "online" && refund) {
    await openRefundRequest(connection, {
      bookingType: "taxi",
      bookingId: ride.id,
      bookingReference: ride.reference,
      userId: ride.userId,
      paidAmount: ride.fare,
      refundAmount: ride.fare,
      currency: ride.currency,
      reason: `Ride cancelled (${by}): ${reason}`,
      policyNote: "Taxi rides cancelled before the trip starts are refunded in full.",
      requestedBy: by === "admin" ? "admin" : by === "customer" ? "customer" : "system",
    });
  } else {
    await cancelPendingPayments(connection, "taxi", ride.id, "Ride cancelled before payment");
  }
  if (driverUser && by !== "driver") {
    await Notification.create(connection, {
      userId: driverUser,
      category: "ride",
      title: "Ride cancelled",
      body: `${ride.pickupLocation} → ${ride.destination} was cancelled${by === "customer" ? " by the customer" : ""}.`,
      link: "/driver",
    });
  }
  if (by !== "customer") {
    await Notification.create(connection, {
      userId: ride.userId,
      category: "ride",
      title: "Your ride was cancelled",
      body: `${ride.reference}: ${reason}`,
      link: rideLink(ride.reference),
    });
  }
}

/* ---------- Driver actions ---------- */

async function approvedDriver(userId) {
  const driver = await Driver.byUserId(userId);
  if (!driver) throw new HttpError(404, "Complete your driver registration first.");
  if (driver.approvalStatus !== "approved" || driver.status !== "active") {
    throw new HttpError(403, "Your driver account must be approved by Tripzo before you can take rides.");
  }
  return driver;
}

async function driverRide(connection, driver, reference, ops) {
  const ride = await lockRide(connection, "t.booking_reference", rideReference(reference), ops);
  if (!ride || ride.driverId !== driver.id) throw new HttpError(404, "This ride isn’t assigned to you.");
  return ride;
}

export async function acceptRide(userId, reference) {
  const driver = await approvedDriver(userId);
  const ops = await Settings.operations();
  await inTransaction(async (connection) => {
    const ride = await driverRide(connection, driver, reference, ops);
    if (ride.status !== "DRIVER_ASSIGNED") throw new HttpError(409, "This ride request is no longer waiting for you.");
    if (ride.offerExpired) throw new HttpError(409, "This ride request has expired.");
    const [[current]] = await connection.execute(
      "SELECT current_lat AS lat, current_lng AS lng, location_updated_at AS at FROM taxi_drivers WHERE id = ?",
      [driver.id],
    );
    await connection.execute(
      `UPDATE taxi_bookings SET status = 'ACCEPTED', accepted_at = NOW(), offer_expires_at = NULL, driver_name = ?, driver_phone = ?,
              vehicle_number = ?, driver_lat = ?, driver_lng = ?, location_updated_at = ? WHERE id = ?`,
      [driver.fullName, driver.phone, driver.vehicleNumber, current?.lat ?? null, current?.lng ?? null, current?.at ?? null, ride.id],
    );
    await connection.execute(
      "UPDATE taxi_ride_offers SET offer_status = 'accepted', responded_at = NOW() WHERE booking_id = ? AND driver_id = ?",
      [ride.id, driver.id],
    );
    await logEvent(connection, ride.id, "ACCEPTED", "driver", userId);
    await Notification.create(connection, {
      userId: ride.userId,
      category: "ride",
      title: "A driver accepted your ride",
      body: `${driver.fullName} · ${driver.vehicleModel || driver.vehicleType || "Taxi"} ${driver.vehicleNumber}`,
      link: rideLink(ride.reference),
    });
  });
  return driverDashboard(userId);
}

/** Takes a waiting ride request away from a driver who went offline or was suspended, and offers it to the next driver. */
export async function withdrawOfferFrom(driverId) {
  const ops = await Settings.operations();
  const rideId = await inTransaction(async (connection) => {
    const [rows] = await connection.execute("SELECT current_booking_id AS bookingId FROM taxi_drivers WHERE id = ?", [driverId]);
    if (!rows[0]?.bookingId) return null;
    const ride = await lockRide(connection, "t.id", rows[0].bookingId, ops);
    if (!ride || ride.status !== "DRIVER_ASSIGNED" || ride.driverId !== driverId) return null;
    await returnToSearch(connection, ride, "withdrawn");
    await logEvent(connection, ride.id, "SEARCHING_DRIVER", "system", null, "The driver became unavailable; trying the next driver");
    return ride.id;
  });
  if (rideId) await advanceRide(rideId).catch(() => {});
  return rideId;
}

export async function rejectRide(userId, reference) {
  const driver = await approvedDriver(userId);
  const ops = await Settings.operations();
  const rideId = await inTransaction(async (connection) => {
    const ride = await driverRide(connection, driver, reference, ops);
    if (ride.status !== "DRIVER_ASSIGNED") throw new HttpError(409, "This ride request is no longer waiting for you.");
    await returnToSearch(connection, ride, "rejected");
    await logEvent(connection, ride.id, "SEARCHING_DRIVER", "driver", userId, "Declined by a driver; trying the next driver");
    return ride.id;
  });
  await advanceRide(rideId).catch(() => {});
  return driverDashboard(userId);
}

const DRIVER_STEPS = {
  DRIVER_ARRIVING: { from: ["ACCEPTED"], column: null, title: "Your driver is on the way" },
  ARRIVED: { from: ["ACCEPTED", "DRIVER_ARRIVING"], column: "arrived_at", title: "Your driver has arrived" },
  IN_PROGRESS: { from: ["ARRIVED"], column: "started_at", title: "Your trip has started" },
  COMPLETED: { from: ["IN_PROGRESS"], column: "completed_at", title: "Trip completed" },
};

export async function updateRideStatus(userId, reference, body = {}) {
  const driver = await approvedDriver(userId);
  const next = String(body.status || "");
  const step = DRIVER_STEPS[next];
  if (!step) throw new HttpError(400, "Choose a valid ride status.");
  const ops = await Settings.operations();
  await inTransaction(async (connection) => {
    const ride = await driverRide(connection, driver, reference, ops);
    if (!step.from.includes(ride.status)) {
      throw new HttpError(409, `A ride that is ${ride.status.toLowerCase().replace(/_/g, " ")} can’t move to ${next.toLowerCase().replace(/_/g, " ")}.`);
    }
    if (next === "COMPLETED") {
      if (ride.paymentMethod === "cash" && body.cashCollected !== true) {
        throw new HttpError(400, "Confirm that you collected the cash fare. If the customer didn’t pay, report a problem instead.");
      }
      const fee = roundMoney((ride.fare * ops["taxi.commissionPercent"]) / 100);
      await connection.execute(
        `UPDATE taxi_bookings SET status = 'COMPLETED', completed_at = NOW(), platform_fee = ?, driver_earning = ?
         ${ride.paymentMethod === "cash" ? ", payment_status = 'PAID'" : ""} WHERE id = ?`,
        [fee, roundMoney(ride.fare - fee), ride.id],
      );
      if (ride.paymentMethod === "cash") {
        await PaymentTransaction.recordCompleted(connection, {
          bookingType: "taxi",
          bookingId: ride.id,
          bookingReference: ride.reference,
          userId: ride.userId,
          provider: "cash",
          amount: ride.fare,
          currency: ride.currency,
          note: `Cash collected by driver #${driver.id}`,
        });
      }
      await releaseDriver(connection, ride, "accepted");
    } else {
      await connection.execute(`UPDATE taxi_bookings SET status = ?${step.column ? `, ${step.column} = NOW()` : ""} WHERE id = ?`, [next, ride.id]);
    }
    await logEvent(connection, ride.id, next, "driver", userId);
    await Notification.create(connection, {
      userId: ride.userId,
      category: "ride",
      title: step.title,
      body: next === "COMPLETED" ? "Thanks for riding with Tripzo. You can rate your driver from the booking page." : `${driver.fullName} · ${driver.vehicleNumber}`,
      link: rideLink(ride.reference),
    });
  });
  return driverDashboard(userId);
}

/** The driver hands an accepted ride back; it goes straight back to matching with a fresh search window. */
export async function driverCancelRide(userId, reference, reasonValue) {
  const driver = await approvedDriver(userId);
  const reason = String(reasonValue || "").trim().slice(0, 255);
  if (reason.length < 3) throw new HttpError(400, "Tell us why you can’t take this ride.");
  const ops = await Settings.operations();
  const rideId = await inTransaction(async (connection) => {
    const ride = await driverRide(connection, driver, reference, ops);
    if (!["ACCEPTED", "DRIVER_ARRIVING"].includes(ride.status)) throw new HttpError(409, "Only a ride you haven’t reached yet can be handed back.");
    await returnToSearch(connection, ride, "withdrawn", { restartSearch: true });
    await logEvent(connection, ride.id, "SEARCHING_DRIVER", "driver", userId, `Driver handed the ride back: ${reason}`);
    await Notification.create(connection, {
      userId: ride.userId,
      category: "ride",
      title: "Finding you another driver",
      body: "Your driver couldn’t make it. We’re matching you with the next nearest driver.",
      link: rideLink(ride.reference),
    });
    return ride.id;
  });
  await advanceRide(rideId).catch(() => {});
  return driverDashboard(userId);
}

/** The customer didn't come to the pickup. Allowed after waiting a few minutes; opens a support ticket. */
export async function reportNoShow(userId, reference, noteValue) {
  const driver = await approvedDriver(userId);
  const note = String(noteValue || "").trim().slice(0, 1000);
  const ops = await Settings.operations();
  await inTransaction(async (connection) => {
    const ride = await driverRide(connection, driver, reference, ops);
    if (ride.status !== "ARRIVED") throw new HttpError(409, "Mark yourself as arrived at the pickup first.");
    if (!ride.noShowAllowed) throw new HttpError(409, `Wait at least ${NO_SHOW_WAIT_MINUTES} minutes at the pickup before reporting a no-show.`);
    await finishCancellation(connection, ride, { by: "driver", actorId: userId, reason: "Customer did not show up at the pickup", refund: false });
    await openSystemTicket(connection, {
      userId,
      requesterRole: "driver",
      category: "customer_no_show",
      subject: `Customer no-show on ${ride.reference}`,
      bookingType: "taxi",
      bookingId: ride.id,
      bookingReference: ride.reference,
      body: note || `Waited at ${ride.pickupLocation} for at least ${NO_SHOW_WAIT_MINUTES} minutes; the customer didn’t arrive.`,
    });
  });
  return driverDashboard(userId);
}

/** Everything the driver app needs on each refresh: profile, the waiting offer, the active ride, today's numbers. */
export async function driverDashboard(userId) {
  const driver = await Driver.byUserId(userId);
  if (!driver) return { registered: false };
  if (driver.approvalStatus === "approved") await sweepRides().catch(() => {});
  const fresh = await Driver.byUserId(userId);
  const [stats, documents] = await Promise.all([Driver.stats(fresh.id), Driver.documents(fresh.id)]);

  let offer = null;
  let activeRide = null;
  if (fresh.currentBookingId) {
    const [rows] = await pool.execute(
      `SELECT t.booking_reference AS reference, t.status, TIMESTAMPDIFF(SECOND, NOW(), t.offer_expires_at) AS secondsLeft,
              o.pickup_distance_km AS pickupDistanceKm
       FROM taxi_bookings t LEFT JOIN taxi_ride_offers o ON o.booking_id = t.id AND o.driver_id = ?
       WHERE t.id = ? AND t.driver_id = ?`,
      [fresh.id, fresh.currentBookingId, fresh.id],
    );
    const row = rows[0];
    if (row) {
      const ride = await TaxiBooking.getByReference(row.reference);
      const summary = {
        reference: ride.bookingReference,
        status: ride.status,
        pickupLocation: ride.pickupLocation,
        destination: ride.destination,
        pickup: ride.pickup,
        dropoff: ride.dropoff,
        pickupDate: ride.pickupDate,
        pickupTime: ride.pickupTime,
        passengers: ride.passengers,
        vehicleType: ride.vehicleType,
        distanceKm: ride.distanceKm,
        estimatedMinutes: ride.estimatedMinutes,
        routePolyline: ride.routePolyline,
        fare: ride.totalAmount,
        currency: ride.currency,
        paymentMethod: ride.paymentMethod,
        paymentStatus: ride.paymentStatus,
        pickupDistanceKm: row.pickupDistanceKm === null ? null : Number(row.pickupDistanceKm),
      };
      if (row.status === "DRIVER_ASSIGNED") {
        offer = { ...summary, secondsLeft: Math.max(0, Number(row.secondsLeft) || 0) };
      } else if (DRIVER_ON_RIDE.includes(row.status)) {
        // The customer's first name and phone are shown only while the driver is on this ride.
        activeRide = {
          ...summary,
          customerName: String(ride.customerName || "").split(" ")[0],
          customerPhone: ride.customerPhone,
          pickupNote: ride.pickupNote,
          arrivedAt: ride.arrivedAt,
          canReportNoShow: row.status === "ARRIVED",
        };
      }
    }
  }
  return { registered: true, driver: fresh, documents, stats, offer, activeRide };
}

/** Completed and cancelled rides the driver handled, with earnings. No customer contact details. */
export async function driverRideHistory(userId) {
  const driver = await Driver.byUserId(userId);
  if (!driver) throw new HttpError(404, "Complete your driver registration first.");
  const [rows] = await pool.execute(
    `SELECT booking_reference AS reference, status, pickup_location AS pickupLocation, destination, pickup_date AS pickupDate,
            TIME_FORMAT(pickup_time, '%H:%i') AS pickupTime, distance_km AS distanceKm, fare, currency, payment_method AS paymentMethod,
            platform_fee AS platformFee, driver_earning AS driverEarning, completed_at AS completedAt, cancelled_at AS cancelledAt,
            cancel_reason AS cancelReason,
            (SELECT rating FROM service_ratings sr WHERE sr.booking_type = 'taxi' AND sr.booking_id = t.id) AS rating
     FROM taxi_bookings t WHERE driver_id = ? AND status IN ('COMPLETED','CANCELLED') ORDER BY id DESC LIMIT 200`,
    [driver.id],
  );
  return rows.map((row) => ({
    ...row,
    distanceKm: row.distanceKm === null ? null : Number(row.distanceKm),
    fare: Number(row.fare),
    platformFee: row.platformFee === null ? null : Number(row.platformFee),
    driverEarning: row.driverEarning === null ? null : Number(row.driverEarning),
    rating: row.rating === null ? null : Number(row.rating),
  }));
}

/* ---------- Dispatch desk (admin) ---------- */

export async function adminRides({ scope = "attention" } = {}) {
  await sweepRides().catch(() => {});
  const filters = {
    attention: "t.status IN ('NO_DRIVER_FOUND','SEARCHING_DRIVER','DRIVER_ASSIGNED') OR (t.status = 'REQUESTED' AND t.payment_method = 'cash')",
    active: "t.status IN ('REQUESTED','SEARCHING_DRIVER','DRIVER_ASSIGNED','NO_DRIVER_FOUND','ACCEPTED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')",
    all: "1 = 1",
  };
  const [rows] = await pool.execute(
    `SELECT t.id, t.booking_reference AS reference, t.ride_type AS rideType, t.status, t.customer_name AS customerName,
            t.customer_phone AS customerPhone, t.pickup_location AS pickupLocation, t.destination, t.pickup_date AS pickupDate,
            TIME_FORMAT(t.pickup_time, '%H:%i') AS pickupTime, t.passengers, COALESCE(t.vehicle_type_name, '—') AS vehicleType,
            t.fare, t.currency, t.payment_method AS paymentMethod, t.payment_status AS paymentStatus, t.driver_name AS driverName,
            t.vehicle_number AS vehicleNumber, t.created_at AS createdAt, t.cancel_reason AS cancelReason,
            (SELECT COUNT(*) FROM taxi_ride_offers o WHERE o.booking_id = t.id) AS offers
     FROM taxi_bookings t WHERE ${filters[scope] || filters.attention}
     ORDER BY t.status = 'NO_DRIVER_FOUND' DESC, t.id DESC LIMIT 500`,
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), fare: Number(row.fare), passengers: Number(row.passengers), offers: Number(row.offers) }));
}

/** Free, approved, online drivers for a ride, nearest first (any distance), for manual assignment. */
export async function availableDriversForRide(rideId) {
  const ops = await Settings.operations();
  const [rides] = await pool.execute(
    `SELECT COALESCE(t.pickup_lat, r.pickup_lat) AS lat, COALESCE(t.pickup_lng, r.pickup_lng) AS lng, t.vehicle_type_id AS vehicleTypeId
     FROM taxi_bookings t LEFT JOIN taxi_routes r ON r.id = t.route_id WHERE t.id = ?`,
    [rideId],
  );
  const ride = rides[0];
  if (!ride) throw new HttpError(404, "Ride not found.");
  if (ride.lat === null) return [];
  const [rows] = await pool.query(
    `SELECT d.id, d.full_name AS fullName, d.phone, d.vehicle_number AS vehicleNumber, v.name AS vehicleType,
            d.vehicle_type_id AS vehicleTypeId, ${distanceSql("d")} AS distanceKm,
            TIMESTAMPDIFF(SECOND, d.location_updated_at, NOW()) AS locationAgeSeconds
     FROM taxi_drivers d JOIN users u ON u.id = d.user_id AND u.account_status = 'active'
     LEFT JOIN taxi_vehicle_types v ON v.id = d.vehicle_type_id
     WHERE d.status = 'active' AND d.approval_status = 'approved' AND d.availability = 'online' AND d.current_booking_id IS NULL
       AND d.current_lat IS NOT NULL AND d.location_updated_at >= NOW() - INTERVAL ? MINUTE
     ORDER BY d.vehicle_type_id = ? DESC, distanceKm LIMIT 50`,
    [ride.lat, ride.lat, ride.lng, ops["taxi.locationFreshMinutes"], ride.vehicleTypeId],
  );
  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    distanceKm: Math.round(Number(row.distanceKm) * 10) / 10,
    sameVehicleType: Number(row.vehicleTypeId) === Number(ride.vehicleTypeId),
    locationAgeSeconds: Number(row.locationAgeSeconds),
  }));
}

/** The dispatch desk offers a waiting ride to a chosen driver, who still has to accept it (5 minutes). */
export async function adminAssignDriver(rideId, driverId) {
  const ops = await Settings.operations();
  return inTransaction(async (connection) => {
    const ride = await lockRide(connection, "t.id", rideId, ops);
    if (!ride) throw new HttpError(404, "Ride not found.");
    if (!["SEARCHING_DRIVER", "NO_DRIVER_FOUND", "REQUESTED"].includes(ride.status)) {
      throw new HttpError(409, "Only a ride that is waiting for a driver can be assigned.");
    }
    if (ride.status === "REQUESTED" && ride.paymentMethod === "online" && ride.paymentStatus !== "PAID") {
      throw new HttpError(409, "This ride hasn’t been paid yet.");
    }
    const matched = await tryMatch(connection, { ...ride, vehicleTypeId: null }, ops, { onlyDriverId: driverId, offerSeconds: 300 });
    if (!matched) throw new HttpError(409, "That driver is no longer online and free. Refresh the list and choose another.");
    if (!ride.searchExpired) return { id: ride.id, status: "DRIVER_ASSIGNED" };
    // A fresh search window, so the offer isn't immediately timed out as a stale search afterwards.
    await connection.execute("UPDATE taxi_bookings SET dispatch_started_at = NOW() WHERE id = ?", [ride.id]);
    return { id: ride.id, status: "DRIVER_ASSIGNED" };
  });
}

export async function adminRedispatch(rideId) {
  const ops = await Settings.operations();
  await inTransaction(async (connection) => {
    const ride = await lockRide(connection, "t.id", rideId, ops);
    if (!ride) throw new HttpError(404, "Ride not found.");
    if (ride.status !== "NO_DRIVER_FOUND") throw new HttpError(409, "Only a ride with no driver found can be searched again.");
    await connection.execute("UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER', dispatch_started_at = NOW() WHERE id = ?", [ride.id]);
    await logEvent(connection, ride.id, "SEARCHING_DRIVER", "admin", null, "Search restarted by the dispatch desk");
  });
  await advanceRide(rideId).catch(() => {});
  return { id: rideId };
}

export async function adminCancelRide(adminId, rideId, reasonValue) {
  const reason = String(reasonValue || "").trim().slice(0, 255);
  if (reason.length < 3) throw new HttpError(400, "Give a reason; the customer will see it.");
  const ops = await Settings.operations();
  await inTransaction(async (connection) => {
    const ride = await lockRide(connection, "t.id", rideId, ops);
    if (!ride) throw new HttpError(404, "Ride not found.");
    if (["COMPLETED", "CANCELLED"].includes(ride.status)) throw new HttpError(409, "This ride has already ended.");
    await finishCancellation(connection, ride, { by: "admin", actorId: adminId, reason });
  });
  return { id: rideId, status: "CANCELLED" };
}
