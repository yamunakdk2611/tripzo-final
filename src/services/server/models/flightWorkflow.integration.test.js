import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";

// This fixture implements only the SQL used by the real schedule, fare, and search models.
// It is deliberately in-memory: the real db.js module (and its TiDB connection) is never loaded.
class FlightFixture {
  schedules = new Map();
  fares = new Map();
  bookings = new Map();
  passengerRows = [];
  passengerCount = 0;
  flightListingSql = null;
  nextScheduleId = 1001;
  nextFareId = 2001;

  reset() {
    this.schedules.clear();
    this.fares.clear();
    this.bookings.clear();
    this.passengerRows = [];
    this.passengerCount = 0;
    this.flightListingSql = null;
    this.nextScheduleId = 1001;
    this.nextFareId = 2001;
  }

  async getConnection() {
    return {
      execute: this.execute.bind(this),
      query: this.query.bind(this),
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    };
  }

  async execute(sql, values = []) {
    const q = sql.replace(/\s+/g, " ").trim();
    if (q.startsWith("SELECT DISTINCT dep.iata_code AS fromCode")) {
      const date = q.includes("CROSS JOIN (SELECT CAST(? AS DATE)") ? values[0] : null;
      return [[...this.schedules.values()].flatMap((schedule) => {
        if (schedule.scheduleStatus !== "scheduled" || (schedule.effectiveUntil && schedule.effectiveUntil < (date || "2026-12-31"))) return [];
        if (date) {
          const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
          if (schedule.effectiveFrom > date || (schedule.operatingDays?.length && !schedule.operatingDays.includes(weekday))) return [];
        }
        return [{ fromCode: "KTM", fromCity: "Kathmandu", fromCountry: "NP", toCode: "PKR", toCity: "Pokhara", toCountry: "NP" }];
      })];
    }
    if (q.startsWith("SELECT (SELECT COUNT(*) FROM airlines")) {
      return [[{ airlineOk: 1, depOk: 1, arrOk: 1 }]];
    }
    if (q.startsWith("SELECT booking_reference AS reference, request_hash AS requestHash")) {
      const row = [...this.bookings.values()].find((booking) => booking.idempotencyKey === values[0]);
      return [row ? [{ reference: row.reference, requestHash: row.requestHash }] : []];
    }
    if (q.startsWith("SELECT COUNT(*) AS n FROM passengers")) {
      const [excludeBookingId, scheduleId, date] = values;
      return [[{ n: this.passengerRows.filter((passenger) => {
        const booking = this.bookings.get(passenger.bookingId);
        return passenger.type !== "INFANT" && booking?.id !== Number(excludeBookingId) && booking?.scheduleId === Number(scheduleId) && booking?.date === date && this.holds(booking);
      }).length }]];
    }
    if (q.startsWith("SELECT setting_key AS settingKey")) return [[]];
    if (q.startsWith("SELECT b.id, b.booking_reference AS reference")) {
      const booking = [...this.bookings.values()].find((item) => item.reference === values[0]);
      return [booking ? [{ id: booking.id, reference: booking.reference, totalAmount: booking.amount, currency: booking.currency, status: "PENDING_PAYMENT", isDemo: 1, travelDate: booking.date, returnDate: null, tripType: "one_way", cabinClass: "economy", contactEmail: "test@example.com", contactPhone: "9800000000", baseAmount: booking.amount, addonsAmount: 0, discount: 0, tax: 0, serviceFee: 0, createdAt: new Date(), holdActive: 1, holdSeconds: 1800, oFlightNumber: "FX-601", oAirline: "Fixture Air", oAirlineCode: "FX", oFromCode: "KTM", oFromCity: "Kathmandu", oFromAirport: "Tribhuvan International", oFromCountry: "NP", oFromZone: "Asia/Kathmandu", oToCode: "PKR", oToCity: "Pokhara", oToAirport: "Pokhara", oToCountry: "NP", oToZone: "Asia/Kathmandu", oDepartureTime: "08:00", oArrivalTime: "08:50", oDayOffset: 0, oCabinClass: "economy", oFareType: "Standard", oFareStatus: "published" }] : []];
    }
    if (q.startsWith("SELECT first_name AS firstName")) return [[]];
    if (q.startsWith("SELECT passenger_index AS passengerIndex")) return [[]];
    if (q.startsWith("INSERT INTO bookings")) {
      const id = this.bookings.size + 1;
      const [reference, scheduleId, fareId, date, _returnId, _returnFareId, _returnDate, _tripType, _cabin, _userId, _email, _phone, _base, _addons, _discount, _tax, _serviceFee, amount, currency, idempotencyKey, requestHash] = values;
      this.bookings.set(id, { id, reference, scheduleId, fareId, date, amount, currency, idempotencyKey, requestHash, status: "PENDING_PAYMENT", paymentStatus: null, createdAt: Date.now() });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith("INSERT INTO passengers")) {
      this.passengerRows.push({ bookingId: Number(values[0]), type: values[3] });
      if (values[3] !== "INFANT") this.passengerCount += 1;
      return [{ insertId: this.passengerRows.length, affectedRows: 1 }];
    }
    if (q.startsWith("INSERT INTO flight_schedules")) {
      const [airlineId, departureAirportId, arrivalAirportId, flightNumber, departureAt, arrivalAt, effectiveFrom, effectiveUntil, operatingDays, scheduleStatus, dataSource, sourceUrl, sourceCheckedOn, aircraft, baggageKg, cabinBaggageKg, seatCapacity, seatRows, seatColumns] = values;
      const id = this.nextScheduleId++;
      this.schedules.set(id, { id, airlineId, departureAirportId, arrivalAirportId, flightNumber, departureAt, arrivalAt, effectiveFrom, effectiveUntil, operatingDays: JSON.parse(operatingDays), scheduleStatus, dataSource, sourceUrl, sourceCheckedOn, aircraft, baggageKg, cabinBaggageKg, seatCapacity, seatRows, seatColumns });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE flight_schedules SET airline_id")) {
      const [airlineId, departureAirportId, arrivalAirportId, flightNumber, departureAt, arrivalAt, effectiveFrom, effectiveUntil, operatingDays, scheduleStatus, dataSource, sourceUrl, sourceCheckedOn, aircraft, baggageKg, cabinBaggageKg, seatCapacity, seatRows, seatColumns, id] = values;
      const schedule = this.schedules.get(Number(id));
      if (!schedule) return [{ affectedRows: 0 }];
      Object.assign(schedule, { airlineId, departureAirportId, arrivalAirportId, flightNumber, departureAt, arrivalAt, effectiveFrom, effectiveUntil, operatingDays: JSON.parse(operatingDays), scheduleStatus, dataSource, sourceUrl, sourceCheckedOn, aircraft, baggageKg, cabinBaggageKg, seatCapacity, seatRows, seatColumns });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE flight_schedules SET schedule_status")) {
      const schedule = this.schedules.get(Number(values[0]));
      if (!schedule || schedule.scheduleStatus === "cancelled") return [{ affectedRows: 0 }];
      schedule.scheduleStatus = "cancelled";
      return [{ affectedRows: 1 }];
    }
    if (q === "SELECT id FROM flight_schedules WHERE id=?") return [this.schedules.has(Number(values[0])) ? [{ id: Number(values[0]) }] : []];
    if (q.startsWith("SELECT amount,currency,fare_source AS fareSource,fare_status AS fareStatus,source_verified_at AS verifiedAt FROM fares")) {
      const fare = this.fares.get(Number(values[0]));
      return [fare ? [{ amount: fare.amount, currency: fare.currency, fareSource: fare.fareSource, fareStatus: fare.status, verifiedAt: fare.verifiedAt }] : []];
    }
    if (q.startsWith("INSERT INTO fares")) {
      const [scheduleId, amount, currency, fareType, cabinClass, refundable, fareStatus, fareSource, verifyFare, validFrom, validUntil, checkedBaggageKg, cabinBaggageKg, cancellationPolicy, bookingConditions] = values;
      const id = this.nextFareId++;
      this.fares.set(id, { id, scheduleId: Number(scheduleId), amount, currency, fareType, cabinClass, refundable, status: fareStatus, fareSource, verifiedAt: verifyFare ? new Date().toISOString() : null, validFrom, validUntil, checkedBaggageKg, cabinBaggageKg, cancellationPolicy, bookingConditions });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE fares SET amount=")) {
      const [amount, currency, fareType, cabinClass, refundable, status, fareSource, verifyFare, retainedVerifiedAt, validFrom, validUntil, checkedBaggageKg, cabinBaggageKg, cancellationPolicy, bookingConditions, id] = values;
      const fare = this.fares.get(Number(id));
      if (!fare) return [{ affectedRows: 0 }];
      Object.assign(fare, { amount, currency, fareType, cabinClass, refundable, status, fareSource, verifiedAt: status !== "published" ? null : verifyFare ? new Date().toISOString() : retainedVerifiedAt, validFrom, validUntil, checkedBaggageKg, cabinBaggageKg, cancellationPolicy, bookingConditions });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE fares SET fare_status='expired'")) {
      const fare = this.fares.get(Number(values[0]));
      if (!fare || fare.status === "expired") return [{ affectedRows: 0 }];
      fare.status = "expired";
      fare.verifiedAt = null;
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("SELECT fs.id, fs.airline_id AS airlineId") && q.includes("ORDER BY fs.departure_at DESC LIMIT 500")) {
      this.flightListingSql = q;
      // TiDB rejects a scalar subquery inside a JOIN ON clause (error: "ON condition doesn't support subqueries yet").
      assert.doesNotMatch(q, /JOIN fares\s+\w+\s+ON\s+\w+\.id\s*=\s*\(\s*SELECT/i);
      return [[...this.schedules.values()].map((schedule) => {
        const scheduleFares = [...this.fares.values()]
          .filter((fare) => fare.scheduleId === schedule.id && ["published", "unverified"].includes(fare.status))
          .sort((a, b) => Number(b.status === "published") - Number(a.status === "published") || Number(a.amount) - Number(b.amount) || a.id - b.id);
        const fare = scheduleFares[0];
        return {
          id: schedule.id,
          airlineId: schedule.airlineId,
          airline: "Fixture Air",
          flightNumber: schedule.flightNumber,
          scheduleStatus: schedule.scheduleStatus,
          operatingDays: JSON.stringify(schedule.operatingDays),
          departureAirportId: schedule.departureAirportId,
          arrivalAirportId: schedule.arrivalAirportId,
          fromCode: "KTM",
          fromAirport: "Tribhuvan International",
          fromCity: "Kathmandu",
          toCode: "PKR",
          toAirport: "Pokhara",
          toCity: "Pokhara",
          fromCountry: "NP",
          toCountry: "NP",
          departureAt: schedule.departureAt.replace(" ", "T").slice(0, 16),
          arrivalAt: schedule.arrivalAt.replace(" ", "T").slice(0, 16),
          effectiveUntil: schedule.effectiveUntil,
          dataSource: schedule.dataSource,
          sourceUrl: schedule.sourceUrl,
          sourceCheckedOn: schedule.sourceCheckedOn,
          price: fare?.amount ?? null,
          currency: fare?.currency ?? null,
          fareStatus: fare?.status ?? null,
          publishedFares: [...this.fares.values()].filter((item) => item.scheduleId === schedule.id && item.status === "published").length,
          aircraft: schedule.aircraft,
          baggageKg: schedule.baggageKg,
          cabinBaggageKg: schedule.cabinBaggageKg,
          seatCapacity: schedule.seatCapacity,
          seatRows: schedule.seatRows,
          seatColumns: schedule.seatColumns,
        };
      })];
    }
    if (q.includes("FROM flight_schedules fs") && q.includes("WHERE dep.iata_code = ?")) {
      const [date, from, to] = values;
      const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
      const rows = [...this.schedules.values()].filter((s) => s.scheduleStatus === "scheduled" && s.effectiveFrom <= date && (!s.effectiveUntil || s.effectiveUntil >= date) && (!s.operatingDays?.length || s.operatingDays.includes(weekday)) && s.departureAirportId === 11 && s.arrivalAirportId === 22 && from === "KTM" && to === "PKR").map((s) => this.scheduleRow(s, date));
      return [rows];
    }
    if (q.includes("FROM flight_schedules fs") && q.includes("WHERE fs.id = ?")) {
      const [date, id] = values;
      const s = this.schedules.get(Number(id));
      if (!s || s.scheduleStatus !== "scheduled" || s.effectiveFrom > date || (s.effectiveUntil && s.effectiveUntil < date)) return [[]];
      const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
      return [[...(!s.operatingDays?.length || s.operatingDays.includes(weekday) ? [this.scheduleRow(s, date)] : [])]];
    }
    throw new Error(`Unexpected fixture SQL: ${q.slice(0, 110)}`);
  }

  async query(sql, values = []) {
    const q = sql.replace(/\s+/g, " ").trim();
    if (q.startsWith("SELECT id FROM flight_schedules WHERE id IN")) return [[]];
    if (!q.includes("FROM fares f")) throw new Error(`Unexpected fixture query: ${q.slice(0, 100)}`);
    const [date, ids, fareId] = values;
    const schedules = Array.isArray(ids) ? ids.map(Number) : [Number(ids)];
    const departure = (id) => this.schedules.get(id)?.departureAt?.slice(11, 19) || "08:00:00";
    const rows = [...this.fares.values()].filter((f) => schedules.includes(f.scheduleId) && (!fareId || Number(fareId) === f.id) && ["published", "unverified"].includes(f.status) && (!f.validFrom || f.validFrom <= `${date} ${departure(f.scheduleId)}`) && (!f.validUntil || f.validUntil > `${date} ${departure(f.scheduleId)}`)).map((f) => ({ id: f.id, scheduleId: f.scheduleId, price: f.amount, currency: f.currency, fareType: f.fareType, status: f.status, source: f.fareSource, verifiedAt: f.verifiedAt, validUntil: f.validUntil, cabinClass: f.cabinClass, refundable: f.refundable, baggageKg: f.checkedBaggageKg, cabinBaggageKg: f.cabinBaggageKg, cancellationPolicy: f.cancellationPolicy, bookingConditions: f.bookingConditions }));
    return [rows];
  }

  holds(booking) {
    return booking?.status === "CONFIRMED" || booking?.status === "COMPLETED" || (booking?.status === "PENDING_PAYMENT" && (!booking.paymentStatus || booking.paymentStatus === "PENDING") && Date.now() - booking.createdAt < 30 * 60 * 1000);
  }

  scheduleRow(s, date) {
    const seatsSold = this.passengerRows.filter((passenger) => {
      const booking = this.bookings.get(passenger.bookingId);
      return passenger.type !== "INFANT" && booking?.scheduleId === s.id && booking?.date === date && this.holds(booking);
    }).length;
    return { id: s.id, airline: "Fixture Air", airlineCode: "FX", airlineLogo: null, flightNumber: s.flightNumber, fromCode: "KTM", fromCity: "Kathmandu", fromAirport: "Tribhuvan International", fromCountry: "NP", fromZone: "Asia/Kathmandu", toCode: "PKR", toCity: "Pokhara", toAirport: "Pokhara", toCountry: "NP", toZone: "Asia/Kathmandu", dep: s.departureAt.slice(11, 16), arr: s.arrivalAt.slice(11, 16), arrivalDayOffset: 0, operatingDays: JSON.stringify(s.operatingDays), validFrom: s.effectiveFrom, validUntil: s.effectiveUntil, dataSource: s.dataSource, sourceUrl: s.sourceUrl, sourceCheckedOn: s.sourceCheckedOn, aircraft: s.aircraft, baggageKg: s.baggageKg, cabinBaggageKg: s.cabinBaggageKg, seatCapacity: s.seatCapacity, seatRows: s.seatRows, seatColumns: s.seatColumns, seatsSold };
  }
}

const fixture = new FlightFixture();
mock.module("../db.js", { defaultExport: fixture });
const [{ default: Admin }, { default: AdminManagement }, { default: Flight }] = await Promise.all([
  import("./Admin.js?flight-workflow-fixture"),
  import("./AdminManagement.js?flight-workflow-fixture"),
  import("./Flight.js?flight-workflow-fixture"),
]);
const { retryFlightRead } = await import("../controllers/flightController.js?flight-workflow-fixture");
const { default: Booking } = await import("./Booking.js?flight-workflow-fixture");
mock.module("./User.js", { defaultExport: { findById: async () => ({ id: 9002, role: "customer", accountStatus: "active" }) } });
const [{ default: requireAdmin }, { createAdminToken }] = await Promise.all([
  import("../Middleware/requireAdmin.js?flight-workflow-fixture"),
  import("../utils/adminToken.js?flight-workflow-fixture"),
]);
beforeEach(() => fixture.reset());

const baseSchedule = (overrides = {}) => ({ airlineId: 1, departureAirportId: 11, arrivalAirportId: 22, flightNumber: "FX-601", departureAt: "2027-03-01T08:00", arrivalAt: "2027-03-01T08:50", operatingDays: ["Monday", "Wednesday"], effectiveUntil: "", seatCapacity: 3, ...overrides });
const baseFare = (overrides = {}) => ({ flightId: 1001, amount: 5500, currency: "NPR", fareType: "Standard", cabinClass: "economy", fareSource: "Admin checked source", fareStatus: "unverified", ...overrides });

test("flight read endpoints retry one transient database connection error only", async () => {
  let attempts = 0;
  const result = await retryFlightRead(async () => {
    attempts += 1;
    if (attempts === 1) throw Object.assign(new Error("temporary connection timeout"), { code: "ETIMEDOUT" });
    return "available";
  });
  assert.equal(result, "available");
  assert.equal(attempts, 2);

  attempts = 0;
  await assert.rejects(retryFlightRead(async () => {
    attempts += 1;
    throw Object.assign(new Error("schema error"), { code: "ER_BAD_FIELD_ERROR" });
  }), { code: "ER_BAD_FIELD_ERROR" });
  assert.equal(attempts, 1);

  attempts = 0;
  await assert.rejects(retryFlightRead(async () => {
    attempts += 1;
    throw Object.assign(new Error("persistent timeout"), { code: "ETIMEDOUT" });
  }), { code: "ETIMEDOUT" });
  assert.equal(attempts, 2);
});

test("flight route suggestions include admin schedules and honor recurring weekdays and schedule expiry", async () => {
  const id = await Admin.saveFlight(baseSchedule({
    departureAt: "2030-12-31T10:00",
    arrivalAt: "2030-12-31T11:00",
    operatingDays: ["Wednesday"],
  }));
  assert.deepEqual((await Flight.routes("2031-01-01")).map((route) => [route.fromCode, route.toCode]), [["KTM", "PKR"]]);
  assert.deepEqual(await Flight.routes("2031-01-02"), []);
  await AdminManagement.createFare(baseFare({
    flightId: id,
    fareStatus: "published",
    verifyFare: true,
    validFrom: "2031-01-01T00:00",
    validUntil: "2031-01-09T00:00",
  }));
  assert.equal(fixture.schedules.get(id).scheduleStatus, "scheduled");
  assert.equal([...fixture.fares.values()][0].status, "published");
  assert.equal([...fixture.fares.values()][0].scheduleId, id);
  assert.deepEqual((await Flight.routes()).map((route) => [route.fromCode, route.toCode]), [["KTM", "PKR"]]);
  assert.deepEqual((await Flight.routes("2031-01-01")).map((route) => [route.fromCode, route.toCode]), [["KTM", "PKR"]]);
  assert.deepEqual(await Flight.routes("2031-01-02"), []);
});

test("Admin creates recurring schedules and manages weekdays and both expiry modes", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  assert.equal(id, 1001);
  assert.deepEqual(fixture.schedules.get(id).operatingDays, ["Monday", "Wednesday"]);
  assert.equal(fixture.schedules.get(id).effectiveUntil, null);
  await Admin.saveFlight(baseSchedule({ operatingDays: ["Monday", "Friday"], effectiveUntil: "2027-04-30" }), id);
  assert.deepEqual(fixture.schedules.get(id).operatingDays, ["Monday", "Friday"]);
  assert.equal(fixture.schedules.get(id).effectiveUntil, "2027-04-30");
});

test("active schedules require a seat allocation and legacy schedules without capacity cannot be booked", async () => {
  await assert.rejects(Admin.saveFlight(baseSchedule({ seatCapacity: null })), {
    status: 400,
    message: /Seat capacity is required/i,
  });

  const id = await Admin.saveFlight(baseSchedule());
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  fixture.schedules.get(id).seatCapacity = null;

  assert.deepEqual(await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" }), []);
  assert.equal(await Flight.offer({ flightId: id, fareId: fare.id, date: "2027-03-01" }), null);
  await assert.rejects(Booking.create({
    tripType: "one_way",
    cabinClass: "economy",
    outbound: { flightId: id, fareId: fare.id, date: "2027-03-01", from: "KTM", to: "PKR" },
    inbound: null,
    passengers: [{ type: "ADULT", firstName: "Test", lastName: "Passenger", seat: null, addonIds: [] }],
    contact: { email: "test@example.com", phone: "9800000000" },
    addonIds: [],
    idempotencyKey: "unknown-capacity",
    requestHash: "unknown-capacity-v1",
    userId: 9001,
  }), { status: 409, message: /no longer available/i });
  assert.equal(fixture.bookings.size, 0);
});

test("an empty operating-day selection defaults to one daily schedule from its start date", async () => {
  const id = await Admin.saveFlight(baseSchedule({
    departureAt: "2030-12-31T10:00",
    arrivalAt: "2030-12-31T11:10",
    operatingDays: [],
    effectiveUntil: "",
  }));
  const schedule = fixture.schedules.get(id);
  assert.equal(fixture.schedules.size, 1);
  assert.equal(schedule.effectiveFrom, "2030-12-31");
  assert.equal(schedule.effectiveUntil, null);
  assert.deepEqual(schedule.operatingDays, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
  await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));

  for (const date of ["2030-12-31", "2031-01-01", "2031-01-02", "2031-01-03"]) {
    const results = await Flight.search({ from: "KTM", to: "PKR", date });
    assert.equal(results.length, 1, `schedule should appear on ${date}`);
    assert.equal(results[0].id, id);
    assert.equal(results[0].flightNumber, "FX-601");
    assert.equal(results[0].dep, "10:00");
    assert.equal(results[0].arr, "11:10");
  }
});

test("empty stored operating days run daily, and recurring search, checkout, and booking use the selected date", async () => {
  const id = await Admin.saveFlight(baseSchedule({
    flightNumber: "U4-2611",
    departureAt: "2031-01-01T10:00",
    arrivalAt: "2031-01-01T11:10",
    operatingDays: [],
    effectiveUntil: "2031-06-30",
    seatCapacity: 2,
  }));
  const schedule = fixture.schedules.get(id);
  schedule.operatingDays = [];
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));

  for (const date of ["2031-01-01", "2031-06-30"]) {
    for (const departureTime of ["09:00", "10:00", "11:00"]) {
      const [result] = await Flight.search({ from: "KTM", to: "PKR", date, departureTime });
      assert.ok(result, `flight should be suggested for ${date} at ${departureTime}`);
      assert.equal(result.flightNumber, "U4-2611");
      assert.equal(result.airline, "Fixture Air");
      assert.equal(result.dep, "10:00");
      assert.equal(result.arr, "11:10");
      assert.equal(result.seatsAvailable, 2);
      assert.equal(result.lowestFare.price, 5500);
      assert.equal(result.departureTimeDifferenceMinutes, 600 - Number(departureTime.slice(0, 2)) * 60);
    }

    const offer = await Flight.offer({ flightId: id, fareId: fare.id, date });
    assert.equal(offer.travelDate, date);
    assert.equal(offer.dep, "10:00");
  }

  const request = {
    tripType: "one_way", cabinClass: "economy",
    outbound: { flightId: id, fareId: fare.id, date: "2031-06-30", from: "KTM", to: "PKR" }, inbound: null,
    passengers: [{ type: "ADULT", firstName: "Date", lastName: "Selected", seat: null, addonIds: [] }],
    contact: { email: "test@example.com", phone: "9800000000" }, addonIds: [],
    idempotencyKey: "recurring-date-booking", requestHash: "recurring-date-booking-v1", userId: 9001,
  };
  await Booking.create(request);
  assert.equal([...fixture.bookings.values()][0].date, "2031-06-30");
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-06-30" }))[0].seatsAvailable, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-06-29" }))[0].seatsAvailable, 2);

  assert.equal(fixture.schedules.size, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2030-12-31" })).length, 0);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-07-01" })).length, 0);
});

test("selected weekdays can begin after the start date and run only on selected weekdays", async () => {
  const id = await Admin.saveFlight(baseSchedule({
    departureAt: "2030-12-31T10:00",
    arrivalAt: "2030-12-31T11:10",
    operatingDays: ["Wednesday"],
  }));
  await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2030-12-31" })).length, 0);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01" })).length, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-02" })).length, 0);
});

test("admin flight listing displays saved details and edits update the same schedule row", async () => {
  const id = await Admin.saveFlight(baseSchedule({ operatingDays: [] }));
  await AdminManagement.createFare(baseFare({ flightId: id, amount: 6400, fareStatus: "published", verifyFare: true }));
  let rows = await Admin.flights();
  assert.match(fixture.flightListingSql, /\(SELECT f2\.amount FROM fares f2 WHERE f2\.flight_schedule_id = fs\.id/);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, id);
  assert.equal(rows[0].airline, "Fixture Air");
  assert.equal(rows[0].fromAirport, "Tribhuvan International");
  assert.equal(rows[0].toAirport, "Pokhara");
  assert.equal(rows[0].departureAt, "2027-03-01T08:00");
  assert.equal(rows[0].arrivalAt, "2027-03-01T08:50");
  assert.deepEqual(rows[0].operatingDays, ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
  assert.equal(rows[0].effectiveUntil, null);
  assert.equal(rows[0].price, 6400);
  assert.equal(rows[0].currency, "NPR");
  assert.equal(rows[0].publishedFares, 1);
  assert.equal(rows[0].seatCapacity, 3);

  await Admin.saveFlight(baseSchedule({
    flightNumber: "FX-777",
    departureAt: "2027-03-01T09:15",
    arrivalAt: "2027-03-01T10:05",
    operatingDays: ["Monday", "Friday"],
    effectiveUntil: "2027-04-30",
  }), id);
  rows = await Admin.flights();
  assert.equal(fixture.schedules.size, 1);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, id);
  assert.equal(rows[0].flightNumber, "FX-777");
  assert.equal(rows[0].departureAt, "2027-03-01T09:15");
  assert.deepEqual(rows[0].operatingDays, ["Monday", "Friday"]);
  assert.equal(rows[0].effectiveUntil, "2027-04-30");

  await Admin.deleteFlight(id);
  rows = await Admin.flights();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].scheduleStatus, "cancelled");
  assert.equal(fixture.flightListingSql.includes("JOIN fares"), false);
});

test("requested-time searches keep flights outside two hours and rank them by closeness", async () => {
  const id = await Admin.saveFlight(baseSchedule({
    departureAt: "2030-12-31T20:00",
    arrivalAt: "2030-12-31T21:10",
    operatingDays: [],
  }));
  await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  const results = await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01", departureTime: "10:00" });
  assert.equal(results.length, 1);
  assert.equal(results[0].departureTimeDifferenceMinutes, 600);
});

test("Daily schedules are visible on each date within their expiry range", async () => {
  const allDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const id = await Admin.saveFlight(baseSchedule({ operatingDays: allDays, effectiveUntil: "2027-03-07" }));
  await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-02" })).length, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-07" })).length, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-08" })).length, 0);
});

test("Admin creates and publishes a fare, making the same schedule visible to customer search", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  const created = await AdminManagement.createFare(baseFare({ flightId: id }));
  assert.equal(created.status, "unverified");
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" })).length, 0);
  await AdminManagement.updateFare(created.id, baseFare({ flightId: id, fareStatus: "published", verifyFare: true, validFrom: "2027-02-01T00:00", validUntil: "2027-04-01T00:00" }));
  const results = await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" });
  assert.equal(results.length, 1);
  assert.equal(results[0].flightNumber, "FX-601");
  assert.equal(results[0].lowestFare.price, 5500);
  assert.equal(results[0].seatsAvailable, 3);
});

test("published status alone cannot verify a fare on create or update", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published" })), { status: 400, message: /Explicitly verify/i });
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true, fareSource: "   " })), { status: 400, message: /Fare source is required/i });
  const created = await AdminManagement.createFare(baseFare({ flightId: id }));
  assert.equal(fixture.fares.get(created.id).verifiedAt, null);
  await assert.rejects(AdminManagement.updateFare(created.id, baseFare({ flightId: id, fareStatus: "published" })), { status: 400, message: /Explicitly verify/i });
  assert.equal(fixture.fares.get(created.id).status, "unverified");
  assert.equal(fixture.fares.get(created.id).verifiedAt, null);
});

test("verified fare amount or source changes require fresh admin attestation", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  const { id: fareId } = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  const originalVerifiedAt = fixture.fares.get(fareId).verifiedAt;
  await AdminManagement.updateFare(fareId, baseFare({ flightId: id, fareStatus: "published" }));
  assert.equal(fixture.fares.get(fareId).verifiedAt, originalVerifiedAt);
  await assert.rejects(AdminManagement.updateFare(fareId, baseFare({ flightId: id, fareStatus: "published", amount: 6200 })), { status: 400, message: /Explicitly verify/i });
  await assert.rejects(AdminManagement.updateFare(fareId, baseFare({ flightId: id, fareStatus: "published", currency: "USD" })), { status: 400, message: /Explicitly verify/i });
  await assert.rejects(AdminManagement.updateFare(fareId, baseFare({ flightId: id, fareStatus: "published", fareSource: "Different fare sheet" })), { status: 400, message: /Explicitly verify/i });
  assert.equal(fixture.fares.get(fareId).amount, 5500);
  assert.equal(fixture.fares.get(fareId).currency, "NPR");
  assert.equal(fixture.fares.get(fareId).fareSource, "Admin checked source");
  assert.equal(fixture.fares.get(fareId).verifiedAt, originalVerifiedAt);
  await AdminManagement.updateFare(fareId, baseFare({ flightId: id, fareStatus: "published", amount: 6200, fareSource: "New airline fare sheet", verifyFare: true }));
  assert.equal(fixture.fares.get(fareId).amount, 6200);
  assert.equal(fixture.fares.get(fareId).fareSource, "New airline fare sheet");
  assert.ok(fixture.fares.get(fareId).verifiedAt);
  await AdminManagement.updateFare(fareId, baseFare({ flightId: id, fareStatus: "unverified", amount: 6400 }));
  assert.equal(fixture.fares.get(fareId).verifiedAt, null);
  assert.equal(fixture.fares.get(fareId).status, "unverified");
});

test("expiring a verified fare clears its verification timestamp", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  const { id: fareId } = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  assert.ok(fixture.fares.get(fareId).verifiedAt);
  await AdminManagement.deleteFare(fareId);
  assert.equal(fixture.fares.get(fareId).status, "expired");
  assert.equal(fixture.fares.get(fareId).verifiedAt, null);
});

test("schedule edits, weekday changes, finite expiry, and deactivation are reflected immediately", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-03" })).length, 1);
  await Admin.saveFlight(baseSchedule({ flightNumber: "FX-777", operatingDays: ["Monday"], effectiveUntil: "2027-03-01" }), id);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-03" })).length, 0);
  const updated = await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" });
  assert.equal(updated[0].flightNumber, "FX-777");
  await Admin.deleteFlight(id);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" })).length, 0);
  assert.equal(await Flight.offer({ flightId: id, fareId: fare.id, date: "2027-03-01" }), null);
});

test("unverified and expired fares are not offered, and invalid fare amounts or currencies fail validation", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  const fare = await AdminManagement.createFare(baseFare({ flightId: id }));
  assert.equal((await Flight.offer({ flightId: id, fareId: fare.id, date: "2027-03-01" })).fare.bookable, false);
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, amount: -1 })), { status: 400 });
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, currency: "NPRX" })), { status: 400 });
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, validFrom: "2027-04-01T00:00", validUntil: "2027-03-01T00:00" })), { status: 400 });
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, validFrom: "2027-02-30T09:00" })), { status: 400, message: /valid date and time/i });
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: id, validUntil: "2027-04-31T12:00" })), { status: 400, message: /valid date and time/i });
  await assert.rejects(AdminManagement.createFare(baseFare({ flightId: 99999 })), { status: 404 });
  await AdminManagement.updateFare(fare.id, baseFare({ flightId: id, fareStatus: "published", verifyFare: true, validUntil: "2027-02-28T23:59" }));
  assert.equal(await Flight.offer({ flightId: id, fareId: fare.id, date: "2027-03-01" }), null);
  await assert.rejects(AdminManagement.updateFare(fare.id, baseFare({ flightId: id, validUntil: "2027-02-30T12:00" })), { status: 400, message: /valid date and time/i });
});

test("search and offer enforce recurring weekday and expiry boundaries", async () => {
  const id = await Admin.saveFlight(baseSchedule({ effectiveUntil: "2027-03-01" }));
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" })).length, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-03" })).length, 0);
  assert.equal(await Flight.offer({ flightId: id, fareId: fare.id, date: "2027-03-03" }), null);
});

test("booking revalidates the fare and seats, creates once, and returns the same booking for an idempotent retry", async () => {
  const id = await Admin.saveFlight(baseSchedule({ seatCapacity: 2 }));
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  const request = {
    tripType: "one_way", cabinClass: "economy", outbound: { flightId: id, fareId: fare.id, date: "2027-03-01", from: "KTM", to: "PKR" }, inbound: null,
    passengers: [{ type: "ADULT", firstName: "Test", lastName: "Passenger", seat: null, addonIds: [] }],
    contact: { email: "test@example.com", phone: "9800000000" }, addonIds: [], idempotencyKey: "isolated-key-1", requestHash: "fixture-request-v1", userId: 9001,
  };
  const created = await Booking.create(request);
  assert.equal(created.status, "PENDING_PAYMENT");
  assert.equal(fixture.bookings.size, 1);
  assert.equal(fixture.passengerCount, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" }))[0].seatsAvailable, 1);
  const duplicate = await Booking.create(request);
  assert.equal(duplicate.duplicate, true);
  assert.equal(fixture.bookings.size, 1);

  const another = { ...request, idempotencyKey: "isolated-key-2", requestHash: "fixture-request-v2" };
  assert.equal((await Booking.create(another)).status, "PENDING_PAYMENT");
  assert.equal(fixture.passengerCount, 2);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2027-03-01" })).length, 0);
  const full = { ...request, idempotencyKey: "isolated-key-4", requestHash: "fixture-request-v4" };
  await assert.rejects(Booking.create(full), { status: 409, message: /no longer available|full|Only 0 seats left/i });
  assert.equal(fixture.bookings.size, 2);
});

test("a booking on one recurring travel date does not consume seats on the next date", async () => {
  const id = await Admin.saveFlight(baseSchedule({
    departureAt: "2030-12-31T10:00",
    arrivalAt: "2030-12-31T11:10",
    operatingDays: [],
    seatCapacity: 1,
  }));
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  const makeRequest = (date, idempotencyKey) => ({
    tripType: "one_way", cabinClass: "economy",
    outbound: { flightId: id, fareId: fare.id, date, from: "KTM", to: "PKR" }, inbound: null,
    passengers: [{ type: "ADULT", firstName: "Date", lastName: "Independent", seat: null, addonIds: [] }],
    contact: { email: "test@example.com", phone: "9800000000" }, addonIds: [],
    idempotencyKey, requestHash: `request-${date}`, userId: 9001,
  });

  await Booking.create(makeRequest("2031-01-01", "date-independent-1"));
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01" })).length, 0);
  const nextDateOffer = await Flight.offer({ flightId: id, fareId: fare.id, date: "2031-01-02" });
  assert.equal(nextDateOffer.seatsAvailable, 1);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-02" })).length, 1);

  await Booking.create(makeRequest("2031-01-02", "date-independent-2"));
  assert.deepEqual([...fixture.bookings.values()].map((booking) => booking.date).sort(), ["2031-01-01", "2031-01-02"]);
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-02" })).length, 0);
});

test("failed, cancelled, and expired payment holds release only that dated demo allocation", async () => {
  const id = await Admin.saveFlight(baseSchedule({ operatingDays: [], seatCapacity: 1 }));
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  const request = {
    tripType: "one_way", cabinClass: "economy",
    outbound: { flightId: id, fareId: fare.id, date: "2031-01-01", from: "KTM", to: "PKR" }, inbound: null,
    passengers: [{ type: "ADULT", firstName: "Hold", lastName: "Release", seat: null, addonIds: [] }],
    contact: { email: "test@example.com", phone: "9800000000" }, addonIds: [],
    idempotencyKey: "hold-release-1", requestHash: "hold-release-request", userId: 9001,
  };
  await Booking.create(request);
  const booking = [...fixture.bookings.values()][0];
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01" })).length, 0);

  booking.paymentStatus = "FAILED";
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01" }))[0].seatsAvailable, 1);
  booking.paymentStatus = "CANCELLED";
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01" }))[0].seatsAvailable, 1);
  booking.paymentStatus = "PENDING";
  booking.createdAt -= 31 * 60 * 1000;
  assert.equal((await Flight.search({ from: "KTM", to: "PKR", date: "2031-01-01" }))[0].seatsAvailable, 1);
  assert.equal(booking.status, "PENDING_PAYMENT", "payment state must not confirm a booking without verification");
});

test("booking refuses a fare that became unverified before checkout", async () => {
  const id = await Admin.saveFlight(baseSchedule());
  const fare = await AdminManagement.createFare(baseFare({ flightId: id, fareStatus: "published", verifyFare: true }));
  await AdminManagement.updateFare(fare.id, baseFare({ flightId: id, fareStatus: "unverified" }));
  const request = {
    tripType: "one_way", cabinClass: "economy", outbound: { flightId: id, fareId: fare.id, date: "2027-03-01", from: "KTM", to: "PKR" }, inbound: null,
    passengers: [{ type: "ADULT", firstName: "Test", lastName: "Passenger", seat: null, addonIds: [] }],
    contact: { email: "test@example.com", phone: "9800000000" }, addonIds: [], idempotencyKey: "isolated-key-3", requestHash: "fixture-request-v3", userId: 9001,
  };
  await assert.rejects(Booking.create(request), { status: 409, message: /no longer available|unverified/i });
  assert.equal(fixture.bookings.size, 0);
});

test("customer credentials are rejected by the admin middleware used by fare mutation routes", async () => {
  process.env.ADMIN_JWT_SECRET = "isolated-flight-workflow-test-secret-32-bytes-minimum";
  const req = { get: (name) => name === "Authorization" ? `Bearer ${createAdminToken({ id: 9002 })}` : undefined };
  const res = { statusCode: 200, payload: null, status(code) { this.statusCode = code; return this; }, json(payload) { this.payload = payload; return this; } };
  let nextCalled = false;
  await requireAdmin(req, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
  assert.match(res.payload.message, /Administrator access is required/);
});
