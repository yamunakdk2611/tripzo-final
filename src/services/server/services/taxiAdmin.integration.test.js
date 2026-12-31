import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";

const state = { driver: null, createdUser: null, notifications: [], withdrawn: [], typeIds: new Set([3, 4]), inserts: [] };
const connection = {
  async beginTransaction() {},
  async commit() {},
  async rollback() {},
  release() {},
  async execute(sql, values = []) {
    const query = sql.replace(/\s+/g, " ").trim();
    if (query.includes("FROM taxi_vehicle_types WHERE id = ? AND status = 'active'")) return [state.typeIds.has(Number(values[0])) ? [{ id: Number(values[0]), name: "Fixture vehicle" }] : []];
    if (query.startsWith("SELECT id FROM taxi_drivers WHERE UPPER(vehicle_number)")) return [[]];
    if (query.includes("FROM taxi_drivers WHERE id = ? FOR UPDATE")) return [state.driver ? [{
      id: state.driver.id,
      userId: state.driver.userId,
      vehicleTypeId: state.driver.vehicleTypeId,
      approvalStatus: state.driver.approvalStatus,
      currentBookingId: state.driver.currentBookingId,
      licenseExpiry: "2035-01-01",
    }] : []];
    if (query.startsWith("SELECT status FROM taxi_bookings")) return [[{ status: state.driver.rideStatus || "DRIVER_ASSIGNED" }]];
    if (query.startsWith("UPDATE taxi_drivers SET vehicle_type_id")) {
      state.driver.vehicleTypeId = Number(values[0]);
      state.driver.approvalStatus = "pending";
      state.driver.availability = "offline";
      state.driver.reviewNote = "Taxi service assignment changed; waiting for review.";
      return [{ affectedRows: 1 }];
    }
    if (query.startsWith("UPDATE taxi_drivers SET status")) {
      state.driver.status = values[0];
      if (values[1] === "inactive") state.driver.availability = "offline";
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected taxi admin SQL: ${query}`);
  },
};
const pool = { getConnection: async () => connection };
const Driver = {
  async create(_connection, data) {
    state.driver = { id: 51, userId: state.createdUser.id, status: "active", approvalStatus: "pending", availability: "offline", currentBookingId: null, ...data };
    return state.driver.id;
  },
  async byId() { return state.driver; },
  async documents() { return []; },
  async stats() { return { trips: 0 }; },
};
const User = {
  async create(data) {
    state.createdUser = { id: 91, fullName: data.fullName, email: data.email, role: data.role };
    return state.createdUser.id;
  },
  async findById() { return state.createdUser; },
};
const Notification = { async create(_connection, row) { state.notifications.push(row); } };

mock.module("../db.js", { defaultExport: pool });
mock.module("../models/Driver.js", { defaultExport: Driver });
mock.module("../models/User.js", { defaultExport: User });
mock.module("../models/Notification.js", { defaultExport: Notification });
mock.module("../models/TaxiBooking.js", { namedExports: { DRIVER_ON_RIDE: ["ACCEPTED", "DRIVER_ARRIVING", "ARRIVED", "IN_PROGRESS"] } });
mock.module("../utils/adminToken.js", { namedExports: { createSessionToken: () => "fixture-session" } });
mock.module("../utils/password.js", { namedExports: { hashPassword: async (value) => `hashed:${value}` } });
mock.module("../utils/storage.js", { namedExports: { discardUpload: async () => {}, readUpload: async () => Buffer.alloc(0), saveUpload: async () => ({}) } });
mock.module("./maps.js", { namedExports: { insideServiceArea: () => true } });
mock.module("./taxiDispatch.js", { namedExports: {
  driverDashboard: async () => ({}),
  withdrawOfferFrom: async (id) => state.withdrawn.push(id),
} });

const { assignDriverVehicleType, registerDriver, setAdminDriverStatus } = await import("./drivers.js?taxi-admin-fixture");

beforeEach(() => {
  state.driver = null;
  state.createdUser = null;
  state.notifications = [];
  state.withdrawn = [];
  state.inserts = [];
});

test("admin-created driver uses the driver role, an active taxi service, and pending/offline defaults", async () => {
  const result = await registerDriver({
    fullName: "Fixture Driver",
    email: "driver-fixture@example.test",
    password: "safe-fixture-password-2035",
    phone: "+977 9800000000",
    licenseNumber: "LIC-2035",
    licenseExpiry: "2035-01-01",
    vehicleTypeId: 3,
    vehicleNumber: "BA 1 PA 0001",
    vehicleModel: "Fixture sedan",
    vehicleColor: "White",
  });
  assert.equal(result.user.role, "driver");
  assert.equal(result.token, "fixture-session");
  assert.equal(state.driver.approvalStatus, "pending");
  assert.equal(state.driver.availability, "offline");
  assert.equal(state.driver.vehicleTypeId, 3);
});

test("changing a driver's taxi service takes them offline and returns approved drivers to review", async () => {
  state.driver = { id: 51, userId: 91, status: "active", approvalStatus: "approved", availability: "online", vehicleTypeId: 3, currentBookingId: null };
  const driver = await assignDriverVehicleType(7, 51, { vehicleTypeId: 4 });
  assert.equal(driver.vehicleTypeId, 4);
  assert.equal(driver.approvalStatus, "pending");
  assert.equal(driver.availability, "offline");
  assert.equal(state.notifications.at(-1).category, "driver_account");
});

test("driver deactivation forces offline; reactivation requires an approved profile", async () => {
  state.driver = { id: 51, userId: 91, status: "active", approvalStatus: "approved", availability: "online", vehicleTypeId: 3, currentBookingId: null };
  const inactive = await setAdminDriverStatus(51, { status: "inactive" });
  assert.equal(inactive.status, "inactive");
  assert.equal(inactive.availability, "offline");
  state.driver.approvalStatus = "pending";
  await assert.rejects(setAdminDriverStatus(51, { status: "active" }), { status: 409 });
});

test("a driver with an active trip cannot be deactivated", async () => {
  state.driver = { id: 51, userId: 91, status: "active", approvalStatus: "approved", availability: "online", vehicleTypeId: 3, currentBookingId: 200, rideStatus: "IN_PROGRESS" };
  await assert.rejects(setAdminDriverStatus(51, { status: "inactive" }), { status: 409 });
  assert.equal(state.driver.status, "active");
});
