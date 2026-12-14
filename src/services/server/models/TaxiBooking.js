import pool from "../db.js";
import { roundMoney } from "../../../lib/pricing.js";

/*
 * Taxi routes (fixed-fare presets), vehicle types (the pricing rules) and ride records. The ride workflow
 * itself (requesting, matching drivers, status changes, cancellation) lives in services/taxiDispatch.js.
 */

const num = (value) => (value === null || value === undefined ? null : Number(value));

export function mapRoute(row) {
  return {
    id: Number(row.id),
    slug: row.slug,
    pickupLocation: row.pickupLocation,
    destination: row.destination,
    description: row.description,
    fare: Number(row.fare),
    currency: row.currency,
    estimatedMinutes: Number(row.estimatedMinutes),
    estimatedDistanceKm: num(row.estimatedDistanceKm),
    maxPassengers: Number(row.maxPassengers),
    vehicleType: row.vehicleType,
    pickup: row.pickupLat === null ? null : { lat: Number(row.pickupLat), lng: Number(row.pickupLng) },
    dropoff: row.dropoffLat === null ? null : { lat: Number(row.dropoffLat), lng: Number(row.dropoffLng) },
  };
}

export const ROUTE_COLUMNS = `id, slug, pickup_location AS pickupLocation, destination, description, fare, currency,
  estimated_minutes AS estimatedMinutes, estimated_distance_km AS estimatedDistanceKm, max_passengers AS maxPassengers,
  vehicle_type AS vehicleType, pickup_lat AS pickupLat, pickup_lng AS pickupLng, dropoff_lat AS dropoffLat, dropoff_lng AS dropoffLng`;

export function mapVehicle(row) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    passengerCapacity: Number(row.passengerCapacity),
    luggageCapacity: Number(row.luggageCapacity),
    baseFare: Number(row.baseFare),
    perKmRate: Number(row.perKmRate),
    perMinuteRate: Number(row.perMinuteRate),
    typicalEtaMinutes: num(row.typicalEtaMinutes),
    currency: row.currency,
  };
}

export const VEHICLE_COLUMNS = `id, name, description, image_url AS imageUrl, passenger_capacity AS passengerCapacity,
  luggage_capacity AS luggageCapacity, base_fare AS baseFare, per_km_rate AS perKmRate, per_minute_rate AS perMinuteRate,
  typical_eta_minutes AS typicalEtaMinutes, currency`;

/** Fixed-route fare: the route's fare plus the vehicle's base fare and its rates over the route's distance and time. */
export function quoteFare(route, vehicle) {
  const baseFare = roundMoney(route.fare + (vehicle?.baseFare || 0));
  const distance = route.estimatedDistanceKm || 0;
  const distanceFare = vehicle ? roundMoney(distance * vehicle.perKmRate + route.estimatedMinutes * vehicle.perMinuteRate) : 0;
  return { baseFare, distanceFare, subtotal: roundMoney(baseFare + distanceFare) };
}

/** Metered fare for a ride between any two points: the vehicle's base fare plus its distance and time rates. */
export function meteredFare(vehicle, { distanceKm, minutes }) {
  const baseFare = roundMoney(vehicle.baseFare);
  const distanceFare = roundMoney(distanceKm * vehicle.perKmRate + minutes * vehicle.perMinuteRate);
  return { baseFare, distanceFare, subtotal: roundMoney(baseFare + distanceFare) };
}

/** Ride statuses in which a driver is attached to the ride and heading to, or carrying, the customer. */
export const DRIVER_ON_RIDE = ["ACCEPTED", "DRIVER_ARRIVING", "ARRIVED", "IN_PROGRESS"];
/** Statuses that are still open (the ride hasn't finished or been cancelled). */
export const OPEN_RIDE = ["REQUESTED", "SEARCHING_DRIVER", "DRIVER_ASSIGNED", "NO_DRIVER_FOUND", ...DRIVER_ON_RIDE, "PENDING", "CONFIRMED", "ON_TRIP"];
/** A customer can cancel until the trip starts. */
export const CUSTOMER_CANCELLABLE = ["REQUESTED", "SEARCHING_DRIVER", "DRIVER_ASSIGNED", "NO_DRIVER_FOUND", "ACCEPTED", "DRIVER_ARRIVING", "ARRIVED", "PENDING", "CONFIRMED"];

const RIDE_SELECT = `
  SELECT t.id, t.booking_reference AS bookingReference, t.ride_type AS rideType, t.user_id AS userId,
         t.customer_name AS customerName, t.customer_phone AS customerPhone, t.customer_email AS customerEmail,
         t.pickup_location AS pickupLocation, t.destination, t.pickup_date AS pickupDate,
         TIME_FORMAT(t.pickup_time, '%H:%i') AS pickupTime, t.pickup_note AS pickupNote, t.passengers,
         t.base_fare AS baseFare, t.distance_fare AS distanceFare, t.discount_amount AS discount, t.tax_amount AS tax,
         t.service_fee AS serviceFee, t.fare AS totalAmount, t.currency, t.distance_km AS distanceKm,
         t.estimated_minutes AS estimatedMinutes, t.route_polyline AS routePolyline, t.payment_method AS paymentMethod,
         t.payment_status AS paymentStatus, t.status, t.driver_id AS driverId, t.driver_name AS driverName,
         t.driver_phone AS driverPhone, t.vehicle_number AS vehicleNumber, t.driver_lat AS driverLat, t.driver_lng AS driverLng,
         t.location_updated_at AS locationUpdatedAt, TIMESTAMPDIFF(SECOND, t.location_updated_at, NOW()) AS locationAgeSeconds,
         t.created_at AS createdAt, t.updated_at AS updatedAt, t.dispatch_started_at AS dispatchStartedAt,
         t.accepted_at AS acceptedAt, t.arrived_at AS arrivedAt, t.started_at AS startedAt, t.completed_at AS completedAt,
         t.cancelled_at AS cancelledAt, t.cancelled_by AS cancelledBy, t.cancel_reason AS cancelReason,
         t.platform_fee AS platformFee, t.driver_earning AS driverEarning,
         COALESCE(t.vehicle_type_name, r.vehicle_type) AS vehicleType, t.vehicle_type_id AS vehicleTypeId,
         v.image_url AS vehicleImage, v.passenger_capacity AS vehicleCapacity, v.luggage_capacity AS vehicleLuggage,
         d.vehicle_model AS vehicleModel, d.vehicle_color AS vehicleColor,
         COALESCE(t.pickup_lat, r.pickup_lat) AS pickupLat, COALESCE(t.pickup_lng, r.pickup_lng) AS pickupLng,
         COALESCE(t.dropoff_lat, r.dropoff_lat) AS dropoffLat, COALESCE(t.dropoff_lng, r.dropoff_lng) AS dropoffLng,
         sp.provider AS paymentProvider,
         (SELECT ROUND(AVG(sr.rating), 1) FROM service_ratings sr WHERE sr.driver_id = t.driver_id) AS driverRating,
         (SELECT COUNT(*) FROM taxi_bookings done WHERE done.driver_id = t.driver_id AND done.status = 'COMPLETED') AS driverTrips
  FROM taxi_bookings t
  LEFT JOIN taxi_routes r ON r.id = t.route_id
  LEFT JOIN taxi_vehicle_types v ON v.id = t.vehicle_type_id
  LEFT JOIN taxi_drivers d ON d.id = t.driver_id
  LEFT JOIN service_payments sp ON sp.booking_type = 'taxi' AND sp.booking_id = t.id`;

const point = (lat, lng) => (lat === null || lat === undefined ? null : { lat: Number(lat), lng: Number(lng) });

function mapRide(row, events = [], rating = null) {
  const total = Number(row.totalAmount);
  const driverVisible = DRIVER_ON_RIDE.includes(row.status) || row.status === "COMPLETED" || row.status === "ON_TRIP";
  const liveStatus = DRIVER_ON_RIDE.includes(row.status) || row.status === "ON_TRIP";
  return {
    bookingReference: row.bookingReference,
    rideType: row.rideType,
    status: row.status,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerEmail: row.customerEmail,
    pickupLocation: row.pickupLocation,
    destination: row.destination,
    pickup: point(row.pickupLat, row.pickupLng),
    dropoff: point(row.dropoffLat, row.dropoffLng),
    pickupDate: row.pickupDate,
    pickupTime: row.pickupTime,
    pickupNote: row.pickupNote,
    passengers: Number(row.passengers),
    vehicleTypeId: num(row.vehicleTypeId),
    vehicleType: row.vehicleType,
    vehicleImage: row.vehicleImage,
    vehicleCapacity: num(row.vehicleCapacity),
    vehicleLuggage: num(row.vehicleLuggage),
    distanceKm: num(row.distanceKm),
    estimatedMinutes: num(row.estimatedMinutes),
    routePolyline: row.routePolyline || null,
    // Bookings made before itemised fares existed only stored the total.
    baseFare: row.baseFare === null ? total : Number(row.baseFare),
    distanceFare: Number(row.distanceFare),
    discount: Number(row.discount),
    tax: Number(row.tax),
    serviceFee: Number(row.serviceFee),
    totalAmount: total,
    currency: row.currency,
    paymentMethod: row.paymentMethod,
    paymentStatus: row.paymentStatus,
    paymentProvider: row.paymentProvider,
    driver:
      driverVisible && row.driverName
        ? {
            name: row.driverName,
            phone: row.status === "COMPLETED" ? null : row.driverPhone,
            vehicleNumber: row.vehicleNumber,
            vehicleModel: row.vehicleModel,
            vehicleColor: row.vehicleColor,
            rating: num(row.driverRating),
            completedTrips: Number(row.driverTrips || 0),
          }
        : null,
    // Only the driver's last reported position while they are on the way or driving, with its age.
    driverLocation:
      liveStatus && row.driverLat !== null && row.locationUpdatedAt
        ? { lat: Number(row.driverLat), lng: Number(row.driverLng), updatedAt: row.locationUpdatedAt, ageSeconds: Number(row.locationAgeSeconds) }
        : null,
    dispatchStartedAt: row.dispatchStartedAt,
    acceptedAt: row.acceptedAt,
    arrivedAt: row.arrivedAt,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    cancelledAt: row.cancelledAt,
    cancelledBy: row.cancelledBy,
    cancelReason: row.cancelReason,
    canCancel: CUSTOMER_CANCELLABLE.includes(row.status),
    events,
    rating,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const TaxiBooking = {
  async routes() {
    const [rows] = await pool.execute(`SELECT ${ROUTE_COLUMNS} FROM taxi_routes WHERE status = 'active' ORDER BY pickup_location, destination`);
    return rows.map(mapRoute);
  },

  async route(id, connection = pool) {
    const [rows] = await connection.execute(`SELECT ${ROUTE_COLUMNS} FROM taxi_routes WHERE id = ? AND status = 'active' LIMIT 1`, [id]);
    return rows.length ? mapRoute(rows[0]) : null;
  },

  async vehicles() {
    const [rows] = await pool.execute(`SELECT ${VEHICLE_COLUMNS} FROM taxi_vehicle_types WHERE status = 'active' ORDER BY sort_order, base_fare, id`);
    return rows.map(mapVehicle);
  },

  async getByReference(reference, connection = pool) {
    const [rows] = await connection.execute(`${RIDE_SELECT} WHERE t.booking_reference = ? LIMIT 1`, [reference]);
    if (!rows.length) return null;
    const [[events], [ratings]] = await Promise.all([
      connection.execute(
        `SELECT status, actor_type AS actor, note, created_at AS createdAt FROM taxi_ride_events WHERE booking_id = ? ORDER BY id`,
        [rows[0].id],
      ),
      connection.execute("SELECT rating, comment, created_at AS createdAt FROM service_ratings WHERE booking_type = 'taxi' AND booking_id = ? LIMIT 1", [rows[0].id]),
    ]);
    return mapRide(rows[0], events, ratings[0] ? { ...ratings[0], rating: Number(ratings[0].rating) } : null);
  },

  /** The customer who made the booking: undefined when there is no such booking, null for a guest booking. */
  async ownerId(reference) {
    const [rows] = await pool.execute("SELECT user_id AS userId FROM taxi_bookings WHERE booking_reference = ? LIMIT 1", [reference]);
    if (!rows.length) return undefined;
    return rows[0].userId === null ? null : Number(rows[0].userId);
  },
};

export default TaxiBooking;
