import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";

import { nepalDateTime } from "../../../lib/format.js";

const state = {
  ride: null,
  drivers: [],
  offers: [],
  events: [],
  notifications: [],
  lockTail: Promise.resolve(),
};

function makeRide(overrides = {}) {
  return {
    id: 501,
    reference: "TAX-0123456789ABCDEF01234567",
    userId: 7,
    status: "DRIVER_ASSIGNED",
    driverId: 51,
    vehicleTypeId: 3,
    paymentMethod: "cash",
    paymentStatus: "PENDING",
    fare: 1000,
    currency: "NPR",
    pickupLocation: "Thamel",
    destination: "Tribhuvan International Airport",
    pickupAt: "2035-01-01 12:00:00",
    pickupLat: 27.7172,
    pickupLng: 85.324,
    offerExpired: false,
    searchExpired: false,
    noShowAllowed: false,
    ...overrides,
  };
}

function makeDriver(id, userId, overrides = {}) {
  return {
    id,
    userId,
    fullName: `Driver ${id}`,
    phone: `+97798000000${id}`,
    vehicleNumber: `BA 1 PA 000${id}`,
    vehicleModel: "Fixture sedan",
    vehicleType: "Sedan",
    approvalStatus: "approved",
    status: "active",
    availability: "online",
    currentBookingId: 501,
    currentLat: 27.72,
    currentLng: 85.32,
    locationUpdatedAt: "2035-01-01 11:55:00",
    ...overrides,
  };
}

function currentRideRow() {
  const ride = state.ride;
  return [{
    id: ride.id,
    reference: ride.reference,
    userId: ride.userId,
    status: ride.status,
    driverId: ride.driverId,
    vehicleTypeId: ride.vehicleTypeId,
    paymentMethod: ride.paymentMethod,
    paymentStatus: ride.paymentStatus,
    fare: ride.fare,
    currency: ride.currency,
    pickupLocation: ride.pickupLocation,
    destination: ride.destination,
    pickupAt: ride.pickupAt,
    pickupLat: ride.pickupLat,
    pickupLng: ride.pickupLng,
    offerExpired: Number(ride.offerExpired),
    searchExpired: Number(ride.searchExpired),
    noShowAllowed: Number(ride.noShowAllowed),
  }];
}

const connection = {
  async beginTransaction() {},
  async commit() {},
  async rollback() {},
  release() {},
  async execute(sql, values = []) {
    const query = sql.replace(/\s+/g, " ").trim();
    if (query.startsWith("SELECT t.id, t.booking_reference AS reference")) {
      const matches = query.includes("WHERE t.id = ?")
        ? Number(values[1]) === state.ride.id
        : values[1] === state.ride.reference;
      return [matches ? currentRideRow() : []];
    }
    if (query.startsWith("SELECT current_lat AS lat")) {
      const driver = state.drivers.find((item) => item.id === Number(values[0]));
      return [driver ? [{ lat: driver.currentLat, lng: driver.currentLng, at: driver.locationUpdatedAt }] : []];
    }
    if (query.startsWith("SELECT status FROM taxi_bookings")) return [[{ status: state.ride.status }]];
    if (query.startsWith("UPDATE taxi_bookings SET payment_status = 'PAID'")) {
      state.ride.paymentStatus = "PAID";
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("SELECT status, CONCAT(pickup_date, ' ', pickup_time) AS pickupAt")) {
      return [[{ status: state.ride.status, pickupAt: state.ride.pickupAt }]];
    }
    if (query.startsWith("UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER', dispatch_started_at = NOW()")) {
      state.ride.status = "SEARCHING_DRIVER";
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("UPDATE taxi_bookings SET status = 'ACCEPTED'")) {
      Object.assign(state.ride, {
        status: "ACCEPTED",
        acceptedAt: new Date(),
        driverName: values[0],
        driverPhone: values[1],
        vehicleNumber: values[2],
        driverLat: values[3],
        driverLng: values[4],
        locationUpdatedAt: values[5],
      });
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("UPDATE taxi_ride_offers SET offer_status = 'accepted'")) {
      const offer = state.offers.find((item) => item.bookingId === Number(values[0]) && item.driverId === Number(values[1]));
      if (offer) offer.status = "accepted";
      return [{ affectedRows: offer ? 1 : 0 }];
    }
    if (query.startsWith("UPDATE taxi_ride_offers SET offer_status = ?")) {
      const offer = state.offers.find((item) => item.bookingId === Number(values[1]) && item.driverId === Number(values[2]));
      if (offer) offer.status = values[0];
      return [{ affectedRows: offer ? 1 : 0 }];
    }
    if (query.startsWith("UPDATE taxi_drivers SET current_booking_id = NULL")) {
      const driver = state.drivers.find((item) => item.id === Number(values[0]));
      if (driver?.currentBookingId === Number(values[1])) driver.currentBookingId = null;
      return [{ affectedRows: driver ? 1 : 0 }];
    }
    if (query.startsWith("UPDATE taxi_bookings SET status = 'SEARCHING_DRIVER'")) {
      state.ride.status = "SEARCHING_DRIVER";
      state.ride.driverId = null;
      state.ride.offerExpired = false;
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("UPDATE taxi_drivers SET current_booking_id = ?")) {
      const driver = state.drivers.find((item) => item.id === Number(values[1]));
      if (!driver || driver.currentBookingId !== null || driver.availability !== "online") return [{ affectedRows: 0 }];
      driver.currentBookingId = Number(values[0]);
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("INSERT INTO taxi_ride_offers")) {
      const [bookingId, driverId, distanceKm] = values;
      state.offers.push({ bookingId: Number(bookingId), driverId: Number(driverId), distanceKm: Number(distanceKm), status: "offered" });
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("UPDATE taxi_bookings SET status = 'DRIVER_ASSIGNED'")) {
      state.ride.status = "DRIVER_ASSIGNED";
      state.ride.driverId = Number(values[0]);
      state.ride.offerExpired = false;
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("INSERT INTO taxi_ride_events")) {
      state.events.push({ bookingId: values[0], status: values[1], actor: values[2], note: values[4] });
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("SELECT t.booking_reference AS reference, t.status, TIMESTAMPDIFF")) {
      const matches = state.ride.id === Number(values[1]) && state.ride.driverId === Number(values[2]);
      return [matches ? [{ reference: state.ride.reference, status: state.ride.status, secondsLeft: 240, pickupDistanceKm: 1 }] : []];
    }
    if (query.startsWith("UPDATE taxi_bookings SET status = 'CANCELLED'")) {
      state.ride.status = "CANCELLED";
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected taxi dispatch fixture SQL: ${query}`);
  },
  async query(sql) {
    const query = sql.replace(/\s+/g, " ").trim();
    if (!query.startsWith("SELECT d.id, d.user_id AS userId")) throw new Error(`Unexpected taxi dispatch fixture query: ${query}`);
    const eligible = state.drivers
      .filter((driver) =>
        driver.currentBookingId === null &&
        driver.availability === "online" &&
        driver.status === "active" &&
        driver.approvalStatus === "approved" &&
        !state.offers.some((offer) => offer.bookingId === state.ride.id && offer.driverId === driver.id),
      )
      .map((driver) => ({ id: driver.id, userId: driver.userId, distanceKm: 1 }));
    return [eligible];
  },
};

const pool = {
  async getConnection() {
    const previous = state.lockTail;
    let unlock;
    state.lockTail = new Promise((resolve) => { unlock = resolve; });
    await previous;
    return { ...connection, release: unlock };
  },
  async execute(sql, values = []) {
    const query = sql.replace(/\s+/g, " ").trim();
    if (query.startsWith("SELECT id FROM taxi_bookings")) return [[]];
    if (query.startsWith("SELECT t.booking_reference AS reference, t.status, TIMESTAMPDIFF")) {
      const driver = state.drivers.find((item) => item.id === Number(values[0]));
      const matches = driver && state.ride.id === Number(values[1]) && state.ride.driverId === Number(values[2]);
      return [matches ? [{ reference: state.ride.reference, status: state.ride.status, secondsLeft: 240, pickupDistanceKm: 1 }] : []];
    }
    throw new Error(`Unexpected taxi dispatch pool SQL: ${query}`);
  },
};

const Driver = {
  async byUserId(userId) {
    return state.drivers.find((driver) => driver.userId === Number(userId)) || null;
  },
  async byId(id) {
    const driver = state.drivers.find((item) => item.id === Number(id));
    return driver ? { userId: driver.userId } : null;
  },
  async stats() { return { trips: 0, fares: 0, earningsToday: 0, acceptanceRate: null }; },
  async documents() { return []; },
};

const TaxiBooking = {
  async getByReference(reference) {
    return {
      bookingReference: reference,
      status: state.ride.status,
      customerName: "Fixture customer",
      customerPhone: "+9779811111111",
      pickupLocation: state.ride.pickupLocation,
      destination: state.ride.destination,
      pickupDate: "2035-01-01",
      pickupTime: "12:00",
      passengers: 1,
      vehicleType: "Sedan",
      distanceKm: 7,
      estimatedMinutes: 25,
      routePolyline: null,
      fare: state.ride.fare,
      totalAmount: state.ride.fare,
      currency: state.ride.currency,
      paymentMethod: state.ride.paymentMethod,
      paymentStatus: state.ride.paymentStatus,
      pickupNote: null,
      driver: state.ride.driverId ? { name: "Assigned driver" } : null,
    };
  },
  async ownerId(reference) { return reference === state.ride.reference ? state.ride.userId : undefined; },
};

mock.module("../db.js", { defaultExport: pool });
mock.module("../models/Driver.js", { defaultExport: Driver });
mock.module("../models/Notification.js", { defaultExport: {
  async create(_connection, notification) { state.notifications.push(notification); },
} });
mock.module("../models/PaymentTransaction.js", { defaultExport: { async recordCompleted() {} } });
mock.module("../models/Settings.js", { defaultExport: {
  async operations() {
    return {
      "taxi.searchMinutes": 10,
      "taxi.offerSeconds": 300,
      "taxi.scheduleLeadMinutes": 30,
      "taxi.locationFreshMinutes": 15,
      "taxi.matchRadiusKm": 10,
      "taxi.commissionPercent": 10,
    };
  },
} });
mock.module("../models/TaxiBooking.js", { defaultExport: TaxiBooking, namedExports: {
  CUSTOMER_CANCELLABLE: ["DRIVER_ASSIGNED", "ACCEPTED"],
  DRIVER_ON_RIDE: ["ACCEPTED", "DRIVER_ARRIVING", "ARRIVED", "IN_PROGRESS"],
  VEHICLE_COLUMNS: "",
  mapVehicle: (value) => value,
  meteredFare: () => ({}),
  quoteFare: () => ({}),
} });
mock.module("./maps.js", { namedExports: {
  drivingRoute: async () => ({}),
  insideServiceArea: () => true,
} });
mock.module("./refunds.js", { namedExports: {
  cancelPendingPayments: async () => {},
  openRefundRequest: async () => {},
} });
mock.module("./support.js", { namedExports: { openSystemTicket: async () => {} } });

const { acceptRide, advanceRide, afterRidePaid, cancelRideForCustomer, rejectRide } = await import("./taxiDispatch.js?taxi-dispatch-fixture");

beforeEach(() => {
  state.ride = makeRide();
  state.drivers = [makeDriver(51, 101)];
  state.offers = [{ bookingId: 501, driverId: 51, status: "offered" }];
  state.events = [];
  state.notifications = [];
  state.lockTail = Promise.resolve();
});

test("concurrent duplicate acceptance only accepts once and notifies the customer", async () => {
  const attempts = await Promise.allSettled([
    acceptRide(101, state.ride.reference),
    acceptRide(101, state.ride.reference),
  ]);
  const failedAttempts = attempts.filter((attempt) => attempt.status === "rejected");
  assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1, failedAttempts.map(({ reason }) => reason.stack).join("\n"));
  assert.equal(attempts.filter((attempt) => attempt.status === "rejected").length, 1);
  assert.equal(attempts.find((attempt) => attempt.status === "rejected").reason.status, 409);
  assert.equal(state.ride.status, "ACCEPTED");
  assert.equal(state.offers[0].status, "accepted");
  assert.equal(state.notifications.filter(({ title }) => title === "A driver accepted your ride").length, 1);
});

test("driver rejection releases that driver and offers the ride to the next available driver", async () => {
  state.drivers.push(makeDriver(52, 102, { currentBookingId: null }));
  await rejectRide(101, state.ride.reference);
  assert.equal(state.ride.status, "DRIVER_ASSIGNED");
  assert.equal(state.ride.driverId, 52);
  assert.equal(state.drivers[0].currentBookingId, null);
  assert.equal(state.drivers[1].currentBookingId, state.ride.id);
  assert.deepEqual(state.offers.map(({ driverId, status }) => [driverId, status]), [[51, "rejected"], [52, "offered"]]);
  assert.ok(state.notifications.some(({ userId, title }) => userId === 102 && title === "New ride request"));
});

test("an expired driver offer is skipped and reassigned to another eligible driver", async () => {
  state.ride.offerExpired = true;
  state.drivers.push(makeDriver(52, 102, { currentBookingId: null }));
  await advanceRide(state.ride.id);
  assert.equal(state.ride.status, "DRIVER_ASSIGNED");
  assert.equal(state.ride.driverId, 52);
  assert.equal(state.offers[0].status, "expired");
  assert.equal(state.offers[1].status, "offered");
});

test("customer cancellation releases an assigned driver and cancels the request", async () => {
  await cancelRideForCustomer(state.ride.userId, state.ride.reference);
  assert.equal(state.ride.status, "CANCELLED");
  assert.equal(state.drivers[0].currentBookingId, null);
  assert.equal(state.offers[0].status, "withdrawn");
  assert.ok(state.notifications.some(({ userId, title }) => userId === 101 && title === "Ride cancelled"));
});

test("verified online payment starts driver matching when a scheduled pickup enters its dispatch window", async () => {
  state.ride.status = "REQUESTED";
  state.ride.driverId = null;
  state.ride.pickupAt = nepalDateTime(1);
  state.drivers = [makeDriver(52, 102, { currentBookingId: null })];
  state.offers = [];

  await afterRidePaid(connection, state.ride.id);
  assert.equal(state.ride.paymentStatus, "PAID");
  assert.equal(state.ride.status, "SEARCHING_DRIVER");

  await advanceRide(state.ride.id);
  assert.equal(state.ride.status, "DRIVER_ASSIGNED");
  assert.equal(state.ride.driverId, 52);
});
