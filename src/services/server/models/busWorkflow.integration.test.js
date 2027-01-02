import assert from "node:assert/strict";
import test, { beforeEach, mock } from "node:test";

class BusFixture {
  routes = [];
  schedules = new Map();
  bookings = new Map();
  passengers = [];
  payments = new Map();
  nextBookingId = 1;
  lockQueries = [];

  reset() {
    this.routes = [{ fromCity: "Kathmandu", toCity: "Pokhara", status: "active" }];
    this.schedules.clear();
    this.bookings.clear();
    this.passengers = [];
    this.payments.clear();
    this.nextBookingId = 1;
    this.lockQueries = [];
    this.schedules.set(10, {
      id: 10, routeId: 20, departureAt: "2030-12-31 08:00", arrivalAt: "2030-12-31 14:00", fare: 1500,
      operatingDays: null, effectiveUntil: null,
      currency: "NPR", reservedSeats: JSON.stringify(["2A"]), scheduleStatus: "scheduled", fromCity: "Kathmandu", toCity: "Pokhara",
      routeStatus: "active", busStatus: "active", operatorStatus: "active",
      boardingPoint: "Gongabu", droppingPoint: "Prithvi Chowk", distanceKm: 200, busNumber: "BA 1 KHA 1234", busType: "Deluxe",
      seatRows: 2, seatsLeft: 1, seatsRight: 1, backRowSeats: 0, amenities: "AC,Wi-Fi", vehicleCategory: "bus", operator: "Fixture Travels",
      operatorLogo: null, operatorPhone: "9800000000", luggagePolicy: "One bag", cancellationPolicy: "Call operator",
    });
  }

  async getConnection() {
    return {
      execute: (sql, values) => this.execute(sql, values, true),
      query: (sql, values) => this.query(sql, values),
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    };
  }

  isHolding(booking) {
    if (["CONFIRMED", "COMPLETED"].includes(booking.status)) return true;
    return booking.status === "PENDING" && booking.paymentStatus === "PENDING" && Date.now() - booking.createdAt < 30 * 60 * 1000
      && !["FAILED", "CANCELLED"].includes(this.payments.get(booking.id));
  }

  runsOnDate(schedule, date) {
    let days = schedule.operatingDays;
    if (typeof days === "string") {
      try { days = JSON.parse(days); } catch { days = []; }
    }
    if (date < schedule.departureAt.slice(0, 10) || (schedule.effectiveUntil && date > schedule.effectiveUntil)) return false;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return !days?.length || days.includes(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday]);
  }

  async execute(sql, values = [], inTransaction = false) {
    const q = sql.replace(/\s+/g, " ").trim();
    if (q.startsWith("SELECT DISTINCT r.origin_city AS fromCity")) {
      return [[...this.routes]
        .map(({ fromCity, toCity }) => ({ fromCity, toCity }))];
    }
    if (q.startsWith("SELECT id FROM bus_routes WHERE id = ?")) return [Number(values[0]) === 20 ? [{ id: 20 }] : []];
    if (q.startsWith("SELECT id FROM buses WHERE id = ?")) return [Number(values[0]) === 30 ? [{ id: 30 }] : []];
    if (q.startsWith("INSERT INTO bus_schedules")) {
      const columns = q.match(/INSERT INTO bus_schedules \(([^)]+)\)/)[1].split(",").map((column) => column.trim());
      const saved = Object.fromEntries(columns.map((column, index) => [column, values[index]]));
      const id = Math.max(...this.schedules.keys()) + 1;
      this.schedules.set(id, {
        ...this.schedules.get(10),
        id,
        routeId: Number(saved.route_id),
        departureAt: saved.departure_at,
        arrivalAt: saved.arrival_at,
        durationMinutes: 360,
        fare: Number(saved.fare),
        currency: saved.currency,
        reservedSeats: saved.reserved_seats,
        operatingDays: saved.operating_days,
        effectiveUntil: saved.effective_until,
        scheduleStatus: saved.schedule_status,
      });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith("SELECT DISTINCT d.travelDate")) {
      const dates = values.slice(0, 30);
      const [from, to, , category] = values.slice(30);
      const matching = dates.filter((date) => [...this.schedules.values()].some((row) => {
        return row.fromCity.toLowerCase() === String(from).toLowerCase() && row.toCity.toLowerCase() === String(to).toLowerCase()
          && (!category || row.vehicleCategory === category)
          && this.runsOnDate(row, date);
      }));
      return [matching.map((travelDate) => ({ travelDate }))];
    }
    if (q.startsWith("SELECT s.id, s.route_id AS routeId")) {
      let rows = [...this.schedules.values()];
      if (q.includes("WHERE LOWER(r.origin_city)")) {
        const [from, to, date] = values;
        rows = rows.filter((row) => row.fromCity.toLowerCase() === String(from).toLowerCase() && row.toCity.toLowerCase() === String(to).toLowerCase()
          && this.runsOnDate(row, date));
      } else if (q.includes("WHERE s.id = ?")) {
        rows = rows.filter((row) => row.id === Number(values[0]));
        if (q.includes("s.departure_at > ?")) this.lockQueries.push(q);
      }
      return [rows.map((row) => ({ ...row, durationMinutes: 360 }))];
    }
    if (q.startsWith("SELECT booking_reference AS reference, request_hash AS requestHash FROM bus_bookings")) {
      const row = [...this.bookings.values()].find((booking) => booking.idempotencyKey === values[0]);
      return [row ? [{ reference: row.reference, requestHash: row.requestHash }] : []];
    }
    if (q.startsWith("INSERT INTO bus_bookings")) {
      const id = this.nextBookingId++;
      const [reference, scheduleId, travelDate, userId, contactName, contactEmail, contactPhone, seatCount, subtotal, discount, tax, serviceFee, total, currency, idempotencyKey, requestHash, boardingPoint, droppingPoint] = values;
      this.bookings.set(id, { id, reference, scheduleId, travelDate, userId, contactName, contactEmail, contactPhone, seatCount, subtotal, discount, tax, serviceFee, total, currency, idempotencyKey, requestHash, boardingPoint, droppingPoint, status: "PENDING", paymentStatus: "PENDING", createdAt: Date.now() });
      return [{ insertId: id, affectedRows: 1 }];
    }
    if (q.startsWith("INSERT INTO bus_booking_passengers")) {
      const [bookingId, seat, fullName, age, gender] = values;
      this.passengers.push({ bookingId: Number(bookingId), seat, fullName, age, gender });
      return [{ insertId: this.passengers.length, affectedRows: 1 }];
    }
    if (q.startsWith("SELECT bk.id, bk.boarding_point AS boardingPoint")) {
      const booking = [...this.bookings.values()].find((item) => item.reference === values[0]);
      if (!booking) return [[]];
      const ledgerStatus = this.payments.get(booking.id) || null;
      const holdActive = this.isHolding(booking) && !ledgerStatus;
      return [[{
        id: booking.id, reference: booking.reference, bookingReference: booking.reference, boardingPoint: booking.boardingPoint,
        droppingPoint: booking.droppingPoint, contactName: booking.contactName, contactEmail: booking.contactEmail, contactPhone: booking.contactPhone,
        seatCount: booking.seatCount, subtotal: booking.subtotal, discount: booking.discount, tax: booking.tax, serviceFee: booking.serviceFee,
        totalAmount: booking.total, currency: booking.currency, status: booking.status, paymentStatus: booking.paymentStatus,
        createdAt: new Date(booking.createdAt), scheduleId: booking.scheduleId, travelDate: booking.travelDate, paymentProvider: null, attemptPaymentStatus: ledgerStatus,
        holdActive: holdActive ? 1 : 0, holdSeconds: Math.max(0, Math.floor((booking.createdAt + 30 * 60 * 1000 - Date.now()) / 1000)),
      }]];
    }
    if (q.startsWith("SELECT seat_number AS seat, full_name AS fullName")) {
      return [this.passengers.filter((row) => row.bookingId === Number(values[0])).map(({ seat, fullName, age, gender }) => ({ seat, fullName, age, gender }))];
    }
    if (q.startsWith("SELECT schedule_id AS scheduleId, DATE_FORMAT(travel_date")) {
      const booking = this.bookings.get(Number(values[0]));
      return [booking ? [{ scheduleId: booking.scheduleId, travelDate: booking.travelDate }] : []];
    }
    if (q.startsWith("SELECT reserved_seats AS reservedSeats, departure_at AS departureAt, arrival_at AS arrivalAt, operating_days")) {
      const schedule = this.schedules.get(Number(values[0]));
      return [schedule ? [schedule] : []];
    }
    if (q.startsWith("SELECT seat_number AS seat FROM bus_booking_passengers WHERE booking_id = ?")) {
      return [this.passengers.filter((row) => row.bookingId === Number(values[0])).map(({ seat }) => ({ seat }))];
    }
    throw new Error(`Unexpected bus fixture SQL: ${q.slice(0, 130)}${inTransaction ? " (transaction)" : ""}`);
  }

  async query(sql, values = []) {
    const q = sql.replace(/\s+/g, " ").trim();
    if (q.startsWith("SELECT route_id AS routeId, stop_name AS name")) return [[]];
    if (q.startsWith("SELECT b.schedule_id AS scheduleId, p.seat_number AS seat")) {
      const [scheduleIds, travelDate, excludeId] = values;
      if (q.includes("FOR UPDATE")) this.lockQueries.push(q);
      return [this.passengers.filter((passenger) => {
        const booking = this.bookings.get(passenger.bookingId);
        return booking && scheduleIds.map(Number).includes(booking.scheduleId) && booking.travelDate === travelDate && booking.id !== Number(excludeId) && this.isHolding(booking);
      }).map((passenger) => ({ scheduleId: this.bookings.get(passenger.bookingId).scheduleId, seat: passenger.seat }))];
    }
    throw new Error(`Unexpected bus fixture query: ${q.slice(0, 130)}`);
  }
}

const fixture = new BusFixture();
mock.module("../db.js", { defaultExport: fixture });
mock.module("./Settings.js", { defaultExport: { servicePricing: async () => ({ discountPercent: 0, taxPercent: 0, serviceFee: 0 }) } });
const { default: BusBooking } = await import("./BusBooking.js?bus-workflow-fixture");
const { default: Catalog } = await import("./Catalog.js?bus-workflow-fixture");
beforeEach(() => fixture.reset());

const passenger = (seat, name = "Test Rider") => ({ seat, fullName: name, age: 30, gender: null });
const createInput = (seats, changes = {}) => ({
  scheduleId: 10, contactName: "Test Customer", contactEmail: "customer@example.com", contactPhone: "9800000000",
  passengers: seats.map((seat, index) => passenger(seat, `Rider ${index + 1}`)), boardingPoint: "Gongabu", droppingPoint: "Prithvi Chowk", ...changes,
});

test("bus and jeep dropdowns show saved admin route locations even when the route is inactive or has no service", async () => {
  assert.deepEqual(await BusBooking.cities(), [{ fromCity: "Kathmandu", toCity: "Pokhara" }]);
  fixture.schedules.clear();
  assert.deepEqual(await BusBooking.cities(), [{ fromCity: "Kathmandu", toCity: "Pokhara" }]);
  fixture.routes[0].status = "inactive";
  assert.deepEqual(await BusBooking.cities(), [{ fromCity: "Kathmandu", toCity: "Pokhara" }]);
});

test("bus search uses dated database schedules and reports configured, reserved, and occupied seats", async () => {
  const results = await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31", passengers: "1", category: "bus" });
  assert.equal(results.length, 1);
  assert.equal(results[0].operator, "Fixture Travels");
  assert.equal(results[0].vehicleCategory, "bus");
  assert.equal(results[0].fare, 1500);
  assert.equal(results[0].availableSeats, 3);
  await assert.rejects(BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-02-30" }), { status: 400 });
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-30" })).length, 0);
});

test("bus search ranks actual available departures by the requested time and rejects invalid times", async () => {
  fixture.schedules.get(10).departureAt = "2030-12-31 10:00";
  const results = await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31", departureTime: "09:00" });
  assert.equal(results.length, 1);
  assert.equal(results[0].departureAt, "2030-12-31 10:00");
  assert.equal(results[0].departureTimeDifferenceMinutes, 60);
  await assert.rejects(
    BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31", departureTime: "25:00" }),
    { status: 400, message: /valid departure time/i },
  );
});

test("recurring buses search by selected weekday and offer the next available dates", async () => {
  const schedule = fixture.schedules.get(10);
  schedule.departureAt = "2030-12-30 08:00";
  schedule.arrivalAt = "2030-12-30 14:00";
  schedule.operatingDays = ["Monday", "Wednesday", "Friday"];
  schedule.effectiveUntil = "2031-01-10";

  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31" })).length, 0);
  const wednesday = await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2031-01-01" });
  assert.equal(wednesday.length, 1);
  assert.equal(wednesday[0].departureAt, "2031-01-01 08:00");
  assert.equal(wednesday[0].arrivalAt, "2031-01-01 14:00");
  const suggestions = await BusBooking.suggestions({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31" });
  assert.equal(suggestions[0].date, "2031-01-01");
  assert.equal(suggestions[0].departures[0].departureAt, "2031-01-01 08:00");
});

test("admin blank weekdays default to daily and one saved schedule books separate future-date seats", async () => {
  const scheduleId = await Catalog.save("bus-schedules", {
    routeId: 20,
    busId: 30,
    departureAt: "2031-01-01 08:00",
    arrivalAt: "2031-01-01 14:00",
    operatingDays: [],
    effectiveUntil: "2031-01-03",
    fare: 1500,
    currency: "NPR",
    reservedSeats: "2A",
    scheduleStatus: "scheduled",
  });
  const schedule = fixture.schedules.get(scheduleId);
  assert.deepEqual(JSON.parse(schedule.operatingDays), ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);

  const daily = (date) => BusBooking.search({ from: "Kathmandu", to: "Pokhara", date }).then((trips) => trips.find((trip) => trip.id === scheduleId));
  assert.equal((await daily("2030-12-31")), undefined);
  assert.equal((await daily("2031-01-01")).departureAt, "2031-01-01 08:00");
  assert.equal((await daily("2031-01-02")).departureAt, "2031-01-02 08:00");
  assert.equal(await daily("2031-01-04"), undefined);
  assert.ok((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2035-01-01" })).some((trip) => trip.id === 10));
  assert.equal((await BusBooking.schedule(scheduleId, "2031-01-02")).departureAt, "2031-01-02 08:00");

  const first = await BusBooking.create(createInput(["1A"], { scheduleId, travelDate: "2031-01-02" }), {
    customerId: 99, idempotencyKey: "61234567-89ab-4cde-8fab-0123456789ab",
  });
  assert.equal(first.travelDate, "2031-01-02");
  assert.equal(first.trip.departureAt, "2031-01-02 08:00");
  await assert.rejects(
    BusBooking.create(createInput(["1A"], { scheduleId, travelDate: "2031-01-02" }), {
      customerId: 100, idempotencyKey: "71234567-89ab-4cde-8fab-0123456789ab",
    }),
    { status: 409, message: /taken/i },
  );

  const second = await BusBooking.create(createInput(["1A"], { scheduleId, travelDate: "2031-01-03" }), {
    customerId: 100, idempotencyKey: "81234567-89ab-4cde-8fab-0123456789ab",
  });
  assert.equal(second.travelDate, "2031-01-03");
  assert.equal(second.trip.departureAt, "2031-01-03 08:00");
  assert.equal((await daily("2031-01-02")).availableSeats, 2);
  assert.equal((await daily("2031-01-03")).availableSeats, 2);
});

test("recurring bus bookings and seat holds are separate for each travel date", async () => {
  const schedule = fixture.schedules.get(10);
  schedule.departureAt = "2030-12-30 08:00";
  schedule.arrivalAt = "2030-12-30 14:00";
  schedule.operatingDays = ["Monday", "Thursday"];
  const first = await BusBooking.create(createInput(["1A", "1B"], { travelDate: "2031-01-02" }), {
    customerId: 99, idempotencyKey: "41234567-89ab-4cde-8fab-0123456789ab",
  });
  const second = await BusBooking.create(createInput(["1A"], { travelDate: "2031-01-06" }), {
    customerId: 100, idempotencyKey: "51234567-89ab-4cde-8fab-0123456789ab",
  });
  assert.equal(first.travelDate, "2031-01-02");
  assert.equal(first.trip.departureAt, "2031-01-02 08:00");
  assert.equal(second.travelDate, "2031-01-06");
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2031-01-02" }))[0].availableSeats, 1);
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2031-01-06" }))[0].availableSeats, 2);
});

test("booking validates seats, stores passenger/date-linked schedule details and is idempotent", async () => {
  const options = { customerId: 99, idempotencyKey: "01234567-89ab-4cde-8fab-0123456789ab" };
  const created = await BusBooking.create(createInput(["1A", "1B"]), options);
  assert.equal(created.status, "PENDING");
  assert.equal(created.seatCount, 2);
  assert.equal(created.trip.departureAt, "2030-12-31 08:00");
  assert.deepEqual(created.passengers.map((row) => row.seat), ["1A", "1B"]);
  assert.equal(created.totalAmount, 3000);
  assert.ok(created.holdExpiresInSeconds > 0 && created.holdExpiresInSeconds <= 1800);
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31", passengers: 2 })).length, 0);
  const duplicate = await BusBooking.create(createInput(["1A", "1B"]), options);
  assert.equal(duplicate.bookingReference, created.bookingReference);
  assert.equal(fixture.bookings.size, 1);
  await assert.rejects(BusBooking.create(createInput(["1A", "1A"]), { customerId: 99, idempotencyKey: "01234567-89ab-4cde-8fab-0123456789ac" }), { status: 400, message: /different seat/i });
  await assert.rejects(BusBooking.create(createInput(["2A"]), { customerId: 99, idempotencyKey: "01234567-89ab-4cde-8fab-0123456789ad" }), { status: 409, message: /reserved|taken/i });
  await assert.rejects(BusBooking.create(createInput(["1A"]), { customerId: 99, idempotencyKey: "01234567-89ab-4cde-8fab-0123456789ae" }), { status: 409, message: /taken/i });
  assert.ok(fixture.lockQueries.some((sql) => /FOR UPDATE/.test(sql)));
  assert.ok(fixture.lockQueries.some((sql) => /FOR UPDATE/.test(sql) && /bus_booking_passengers/.test(sql)));
});

test("failed, cancelled and expired payment allocations are immediately reusable", async () => {
  const created = await BusBooking.create(createInput(["1A"]), { customerId: 99, idempotencyKey: "11234567-89ab-4cde-8fab-0123456789ab" });
  const id = [...fixture.bookings.keys()][0];
  fixture.payments.set(id, "FAILED");
  let booking = await BusBooking.getByReference(created.bookingReference);
  assert.equal(booking.holdExpiresInSeconds, 0);
  assert.equal(booking.attemptPaymentStatus, "FAILED");
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31" }))[0].availableSeats, 3);
  fixture.payments.set(id, "CANCELLED");
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31" }))[0].availableSeats, 3);
  fixture.payments.delete(id);
  fixture.bookings.get(id).status = "CANCELLED";
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31" }))[0].availableSeats, 3);
  fixture.bookings.get(id).status = "PENDING";
  fixture.bookings.get(id).createdAt -= 31 * 60 * 1000;
  booking = await BusBooking.getByReference(created.bookingReference);
  assert.equal(booking.holdExpired, true);
  assert.equal((await BusBooking.search({ from: "Kathmandu", to: "Pokhara", date: "2030-12-31" }))[0].availableSeats, 3);
});

test("payment revalidation rejects a seat rebooked after a failed hold is released", async () => {
  const options = { customerId: 99, idempotencyKey: "21234567-89ab-4cde-8fab-0123456789ab" };
  const first = await BusBooking.create(createInput(["1A"]), options);
  const firstId = [...fixture.bookings.keys()][0];
  fixture.payments.set(firstId, "FAILED");
  await BusBooking.create(createInput(["1A"]), { customerId: 100, idempotencyKey: "31234567-89ab-4cde-8fab-0123456789ab" });
  const connection = await fixture.getConnection();
  await assert.rejects(BusBooking.assertSeatsStillHeld(connection, firstId), { status: 409, message: /seat 1A/i });
  assert.notEqual(first.bookingReference, [...fixture.bookings.values()][1].reference);
});
