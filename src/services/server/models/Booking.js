import { randomBytes } from "node:crypto";
import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Flight, { HOLD_MINUTES, NEPAL_COUNTRY, addDays, flightMinutes, mapSeats, seatedCount, takenSeats } from "./Flight.js";
import Notification from "./Notification.js";
import PaymentTransaction from "./PaymentTransaction.js";
import Settings from "./Settings.js";
import { refundLatePayment } from "../services/refunds.js";
import { priceTotals, roundMoney, travellerFare } from "../../../lib/pricing.js";

const makeReference = () =>
  `TZ-DEMO-${randomBytes(10).toString("hex").toUpperCase()}`;

const makeItinerary = () => `ITN-${randomBytes(5).toString("hex").toUpperCase()}`;

/** Confirms a paid booking and gives it a Tripzo itinerary number (never an airline PNR or e-ticket number). */
async function confirmBooking(connection, bookingId) {
  await connection.execute(
    `UPDATE bookings SET booking_status = 'CONFIRMED', confirmed_at = NOW(), itinerary_number = COALESCE(itinerary_number, ?)
     WHERE id = ? AND booking_status = 'PENDING_PAYMENT'`,
    [makeItinerary(), bookingId],
  );
}

const maskDocument = (value) => (value ? `${"•".repeat(Math.max(0, String(value).length - 3))}${String(value).slice(-3)}` : null);

async function existingByKey(connection, idempotencyKey, requestHash) {
  const [rows] = await connection.execute(
    `SELECT booking_reference AS reference, request_hash AS requestHash
     FROM bookings WHERE idempotency_key = ? LIMIT 1`,
    [idempotencyKey],
  );
  if (!rows.length) return null;
  if (rows[0].requestHash !== requestHash) {
    throw new HttpError(409, "This booking request key was already used for different details.");
  }
  return rows[0].reference;
}

/** Checks the seats chosen for one leg against its seat map and the seats already held. */
function checkSeats(leg, chosen, taken) {
  if (!leg.seatMap) {
    if (chosen.some(Boolean)) throw new HttpError(400, `Seats can’t be chosen on ${leg.flightNumber}; they’re assigned at check-in.`);
    return;
  }
  const valid = new Set(mapSeats(leg.seatMap));
  const picked = chosen.filter(Boolean);
  if (new Set(picked).size !== picked.length) throw new HttpError(400, "Two passengers can’t share a seat.");
  for (const seat of picked) {
    if (!valid.has(seat)) throw new HttpError(400, `Seat ${seat} doesn’t exist on ${leg.flightNumber}.`);
    if (taken.includes(seat)) throw new HttpError(409, `Seat ${seat} on ${leg.flightNumber} was just taken. Choose another.`);
  }
}

/** International flights need a passport for every traveller, valid beyond the last flight. */
function checkPassports(passengers, lastTravelDate) {
  passengers.forEach((passenger, index) => {
    const label = `Passenger ${index + 1}`;
    if (passenger.documentType !== "passport" || !passenger.documentNumber) {
      throw new HttpError(400, `${label}: international flights need a passport number for every traveller, including children and infants.`);
    }
    if (!passenger.documentCountry) throw new HttpError(400, `${label}: enter the passport’s issuing country.`);
    if (!passenger.documentExpiry) throw new HttpError(400, `${label}: enter the passport’s expiry date.`);
    if (passenger.documentExpiry <= lastTravelDate) throw new HttpError(400, `${label}: the passport must still be valid after the last flight.`);
  });
}

const Booking = {
  /**
   * Creates a pending booking after re-checking every leg, fare, seat, add-on and price on the server.
   * `passengers` and `contact` are validated by the controller; document rules that depend on the route
   * (passports for international flights) are checked here once the legs are known.
   */
  async create({ tripType, cabinClass, outbound, inbound, passengers, contact, addonIds, idempotencyKey, requestHash, userId }) {
    // Read outside the transaction: a plain read inside it would fix the snapshot before the schedule lock below.
    const duplicate = await existingByKey(pool, idempotencyKey, requestHash);
    if (duplicate) return { ...(await this.getByReference(duplicate)), duplicate: true };

    const requests = [["outbound", outbound], ["return", inbound]].filter(([, request]) => request);
    const connection = await pool.getConnection();
    let committed = false;

    try {
      await connection.beginTransaction();
      // Locking every schedule first (in id order, so two round trips can't deadlock) serialises bookings on the
      // same flight. Everything read after this sees the other bookings that committed while we waited.
      const scheduleIds = [...new Set(requests.map(([, request]) => Number(request.flightId)))].sort((a, b) => a - b);
      await connection.query("SELECT id FROM flight_schedules WHERE id IN (?) ORDER BY id FOR UPDATE", [scheduleIds]);

      const legs = [];
      for (const [label, request] of requests) {
        const leg = await Flight.offer(request, connection);
        if (!leg || leg.fromCode !== request.from || leg.toCode !== request.to) {
          throw new HttpError(409, `The ${label} flight or its fare is no longer available for the selected date.`);
        }
        if (!leg.fare.bookable) {
          throw new HttpError(409, `The ${label} fare is an unverified estimate and can’t be booked.`);
        }
        if (leg.cabinClass !== cabinClass) throw new HttpError(409, `The ${label} fare is not in the selected cabin.`);
        legs.push(leg);
      }
      const [out, back] = legs;
      if (tripType === "round_trip" && !back) throw new HttpError(400, "Choose a return flight.");
      if (back && back.currency !== out.currency) throw new HttpError(409, "Both flights must be priced in the same currency.");
      if (back && Date.parse(back.departsAt) <= Date.parse(out.departsAt) + out.mins * 60000) {
        throw new HttpError(400, "The return flight must leave after the outbound flight lands.");
      }

      if (legs.some((leg) => leg.scope === "international")) checkPassports(passengers, (back || out).travelDate);

      const seated = passengers.filter((passenger) => passenger.type !== "INFANT").length;
      for (const leg of legs) {
        if (leg.seatCapacity === null) continue;
        const left = leg.seatCapacity - (await seatedCount(connection, leg.id, leg.travelDate));
        if (left < seated) {
          throw new HttpError(409, left > 0 ? `Only ${left} seat${left === 1 ? "" : "s"} left on ${leg.flightNumber}.` : `${leg.flightNumber} is full on this date.`);
        }
      }
      checkSeats(out, passengers.map((passenger) => passenger.seat), out.takenSeats);
      if (back) checkSeats(back, passengers.map((passenger) => passenger.returnSeat), back.takenSeats);

      const catalogue = addonIds.length ? await Flight.addons() : [];
      const addonById = new Map(catalogue.map((addon) => [addon.id, addon]));
      const chosenAddons = passengers.flatMap((passenger, index) =>
        passenger.addonIds.map((id) => {
          const addon = addonById.get(id);
          if (!addon) throw new HttpError(409, "One of the selected extras is no longer offered.");
          if (addon.currency !== out.currency) throw new HttpError(409, `${addon.name} is priced in a different currency.`);
          return { ...addon, passengerIndex: index };
        }),
      );

      const pricing = await Settings.servicePricing("flight", connection);
      const baseAmount = roundMoney(
        legs.reduce((sum, leg) => sum + passengers.reduce((legSum, passenger) => legSum + travellerFare(leg.price, passenger.type, pricing), 0), 0),
      );
      const addonsAmount = roundMoney(chosenAddons.reduce((sum, addon) => sum + addon.price, 0));
      const totals = priceTotals(baseAmount + addonsAmount, pricing);
      if (!Number.isFinite(totals.total) || totals.total <= 0 || !/^[A-Z]{3}$/.test(out.currency || "")) {
        throw new HttpError(409, "The selected flight does not have a usable price.");
      }

      const reference = makeReference();
      const [insertResult] = await connection.execute(
        `INSERT INTO bookings (
           booking_reference, flight_schedule_id, fare_id, travel_date, return_schedule_id, return_fare_id, return_date,
           trip_type, cabin_class, user_id, contact_email, contact_phone, base_amount, addons_amount, discount_amount,
           tax_amount, service_fee, total_amount, currency, booking_status, idempotency_key, request_hash, is_demo
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PAYMENT', ?, ?, 1)`,
        [
          reference, out.id, out.fareId, out.travelDate, back?.id ?? null, back?.fareId ?? null, back?.travelDate ?? null,
          tripType, cabinClass, userId, contact.email, contact.phone, baseAmount, addonsAmount, totals.discount, totals.tax,
          totals.serviceFee, totals.total, out.currency, idempotencyKey, requestHash,
        ],
      );
      const bookingId = insertResult.insertId;

      for (const passenger of passengers) {
        await connection.execute(
          `INSERT INTO passengers (booking_id, first_name, last_name, passenger_type, date_of_birth, gender, nationality,
                                   document_type, document_number, document_country, document_expiry, seat_number, return_seat_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            bookingId, passenger.firstName, passenger.lastName, passenger.type, passenger.dateOfBirth, passenger.gender,
            passenger.nationality, passenger.documentType, passenger.documentNumber, passenger.documentCountry, passenger.documentExpiry,
            passenger.seat, back ? passenger.returnSeat : null,
          ],
        );
      }
      for (const addon of chosenAddons) {
        await connection.execute(
          "INSERT INTO booking_addons (booking_id, addon_id, passenger_index, name, category, price) VALUES (?, ?, ?, ?, ?, ?)",
          [bookingId, addon.id, addon.passengerIndex, addon.name, addon.category, addon.price],
        );
      }

      await connection.commit();
      committed = true;
      return { ...(await this.getByReference(reference)), duplicate: false };
    } catch (error) {
      if (!committed) await connection.rollback();
      if (error.code === "ER_DUP_ENTRY") {
        const existing = await existingByKey(pool, idempotencyKey, requestHash);
        if (existing) return { ...(await this.getByReference(existing)), duplicate: true };
      }
      throw error;
    } finally {
      connection.release();
    }
  },

  /** The customer who made the booking: undefined when there is no such booking, null for a guest booking. */
  async ownerId(reference) {
    const [rows] = await pool.execute("SELECT user_id AS userId FROM bookings WHERE booking_reference = ? LIMIT 1", [reference]);
    if (!rows.length) return undefined;
    return rows[0].userId === null ? null : Number(rows[0].userId);
  },

  async getByReference(reference, connection = pool) {
    const leg = (prefix, schedule, fare) => `
      ${schedule}.flight_number AS ${prefix}FlightNumber, ${prefix}al.airline_name AS ${prefix}Airline,
      ${prefix}al.iata_code AS ${prefix}AirlineCode, ${prefix}al.logo_url AS ${prefix}AirlineLogo,
      ${prefix}dep.iata_code AS ${prefix}FromCode, ${prefix}dep.city AS ${prefix}FromCity,
      ${prefix}dep.airport_name AS ${prefix}FromAirport, ${prefix}dep.country_code AS ${prefix}FromCountry, ${prefix}dep.timezone AS ${prefix}FromZone,
      ${prefix}arr.iata_code AS ${prefix}ToCode, ${prefix}arr.city AS ${prefix}ToCity,
      ${prefix}arr.airport_name AS ${prefix}ToAirport, ${prefix}arr.country_code AS ${prefix}ToCountry, ${prefix}arr.timezone AS ${prefix}ToZone,
      DATE_FORMAT(${schedule}.departure_at, '%H:%i') AS ${prefix}DepartureTime,
      DATE_FORMAT(${schedule}.arrival_at, '%H:%i') AS ${prefix}ArrivalTime,
      DATEDIFF(${schedule}.arrival_at, ${schedule}.departure_at) AS ${prefix}DayOffset,
      ${schedule}.aircraft AS ${prefix}Aircraft, ${schedule}.baggage_kg AS ${prefix}BaggageKg,
      ${schedule}.cabin_baggage_kg AS ${prefix}CabinBaggageKg, ${schedule}.data_source AS ${prefix}DataSource,
      ${fare}.fare_type AS ${prefix}FareType, ${fare}.cabin_class AS ${prefix}CabinClass,
      ${fare}.fare_status AS ${prefix}FareStatus, ${fare}.refundable AS ${prefix}Refundable,
      ${fare}.checked_baggage_kg AS ${prefix}FareBaggageKg, ${fare}.cabin_baggage_kg AS ${prefix}FareCabinBaggageKg,
      ${fare}.cancellation_policy AS ${prefix}CancellationPolicy, ${fare}.booking_conditions AS ${prefix}BookingConditions`;
    const joins = (prefix, schedule) => `
      LEFT JOIN airlines ${prefix}al ON ${prefix}al.id = ${schedule}.airline_id
      LEFT JOIN airports ${prefix}dep ON ${prefix}dep.id = ${schedule}.departure_airport_id
      LEFT JOIN airports ${prefix}arr ON ${prefix}arr.id = ${schedule}.arrival_airport_id`;

    const [rows] = await connection.execute(
      `SELECT b.id, b.booking_reference AS reference, b.itinerary_number AS itineraryNumber, b.confirmed_at AS confirmedAt,
              b.total_amount AS totalAmount, b.currency, b.booking_status AS status,
              b.is_demo AS isDemo, b.travel_date AS travelDate, b.return_date AS returnDate, b.trip_type AS tripType,
              b.cabin_class AS cabinClass, b.contact_email AS contactEmail, b.contact_phone AS contactPhone,
              b.base_amount AS baseAmount, b.addons_amount AS addonsAmount, b.discount_amount AS discount,
              b.tax_amount AS tax, b.service_fee AS serviceFee, b.created_at AS createdAt,
              b.booking_status = 'PENDING_PAYMENT' AND b.created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE
                AND (dp.payment_status IS NULL OR dp.payment_status = 'PENDING') AS holdActive,
              TIMESTAMPDIFF(SECOND, NOW(), b.created_at + INTERVAL ${HOLD_MINUTES} MINUTE) AS holdSeconds,
              ${leg("o", "fs", "f")}, ${leg("r", "rfs", "rf")},
              fo.airline AS offerAirline, fo.flight_number AS offerFlightNumber, fo.origin_code AS offerFromCode,
              fo.destination_code AS offerToCode,
              dp.payment_status AS paymentStatus, dp.provider AS paymentProvider, dp.transaction_reference AS transactionReference,
              dp.updated_at AS paidAt
       FROM bookings b
       LEFT JOIN flight_schedules fs ON fs.id = b.flight_schedule_id
       LEFT JOIN fares f ON f.id = b.fare_id
       ${joins("o", "fs")}
       LEFT JOIN flight_schedules rfs ON rfs.id = b.return_schedule_id
       LEFT JOIN fares rf ON rf.id = b.return_fare_id
       ${joins("r", "rfs")}
       LEFT JOIN flight_offers fo ON fo.id = b.flight_offer_id
       LEFT JOIN demo_payments dp ON dp.booking_id = b.id
       WHERE b.booking_reference = ?
       LIMIT 1`,
      [reference],
    );
    if (!rows.length) return null;
    const row = rows[0];

    const [[passengerRows], [addonRows]] = await Promise.all([
      connection.execute(
        `SELECT first_name AS firstName, last_name AS lastName, passenger_type AS type, gender, nationality,
                document_type AS documentType, document_number AS documentNumber, document_country AS documentCountry,
                seat_number AS seat, return_seat_number AS returnSeat
         FROM passengers WHERE booking_id = ? ORDER BY id`,
        [row.id],
      ),
      connection.execute("SELECT passenger_index AS passengerIndex, name, category, price FROM booking_addons WHERE booking_id = ? ORDER BY id", [row.id]),
    ]);

    const num = (value) => (value === null || value === undefined ? null : Number(value));
    const legOf = (prefix, date) => {
      const value = (key) => row[`${prefix}${key}`];
      if (!value("FlightNumber")) return null;
      const dayOffset = Number(value("DayOffset") || 0);
      const arrivalDate = date ? addDays(date, dayOffset) : null;
      return {
        date,
        arrivalDate,
        airline: value("Airline"),
        airlineCode: value("AirlineCode"),
        airlineLogo: value("AirlineLogo") || null,
        flightNumber: value("FlightNumber"),
        fromCode: value("FromCode"),
        fromCity: value("FromCity"),
        fromAirport: value("FromAirport"),
        toCode: value("ToCode"),
        toCity: value("ToCity"),
        toAirport: value("ToAirport"),
        scope: value("FromCountry") === NEPAL_COUNTRY && value("ToCountry") === NEPAL_COUNTRY ? "domestic" : "international",
        departureTime: value("DepartureTime"),
        arrivalTime: value("ArrivalTime"),
        arrivalDayOffset: dayOffset,
        minutes: date
          ? flightMinutes({ date, dep: value("DepartureTime"), arrivalDate, arr: value("ArrivalTime"), fromZone: value("FromZone"), toZone: value("ToZone") })
          : null,
        aircraft: value("Aircraft"),
        dataSource: value("DataSource"),
        cabinClass: value("CabinClass"),
        fareType: value("FareType"),
        fareStatus: value("FareStatus"),
        refundable: value("Refundable") === null ? null : Boolean(Number(value("Refundable"))),
        baggageKg: num(value("FareBaggageKg")) ?? num(value("BaggageKg")),
        cabinBaggageKg: num(value("FareCabinBaggageKg")) ?? num(value("CabinBaggageKg")),
        cancellationPolicy: value("CancellationPolicy") || null,
        bookingConditions: value("BookingConditions") || null,
      };
    };

    const outbound = legOf("o", row.travelDate);
    const total = Number(row.totalAmount);
    return {
      reference: row.reference,
      itineraryNumber: row.itineraryNumber,
      totalAmount: total,
      currency: row.currency,
      status: row.status,
      isDemo: Boolean(row.isDemo),
      tripType: row.tripType,
      cabinClass: row.cabinClass,
      travelDate: row.travelDate,
      returnDate: row.returnDate,
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      // Bookings made before itemised totals were stored only have the total.
      baseAmount: row.baseAmount === null ? total : Number(row.baseAmount),
      addonsAmount: Number(row.addonsAmount),
      discount: Number(row.discount),
      tax: Number(row.tax),
      serviceFee: Number(row.serviceFee),
      createdAt: row.createdAt,
      confirmedAt: row.confirmedAt,
      holdExpiresInSeconds: Number(row.holdActive) ? Math.max(0, Number(row.holdSeconds)) : 0,
      outbound,
      inbound: legOf("r", row.returnDate),
      // Flat fields kept for screens written before round trips existed.
      airline: outbound?.airline || row.offerAirline,
      flightNumber: outbound?.flightNumber || row.offerFlightNumber,
      fromCode: outbound?.fromCode || row.offerFromCode,
      toCode: outbound?.toCode || row.offerToCode,
      departureTime: outbound?.departureTime || null,
      arrivalTime: outbound?.arrivalTime || null,
      fareStatus: outbound?.fareStatus || null,
      paymentStatus: row.paymentStatus === "SUCCESS" ? "SIMULATED_SUCCESS" : row.paymentStatus,
      paymentProvider: row.paymentProvider,
      paidAt: row.paymentStatus === "SUCCESS" ? row.paidAt : null,
      passengers: passengerRows.map((passenger, index) => ({
        name: [passenger.firstName, passenger.lastName].filter(Boolean).join(" "),
        type: passenger.type,
        gender: passenger.gender,
        nationality: passenger.nationality,
        documentType: passenger.documentType,
        documentNumber: maskDocument(passenger.documentNumber),
        documentCountry: passenger.documentCountry,
        seat: passenger.seat,
        returnSeat: passenger.returnSeat,
        addons: addonRows.filter((addon) => Number(addon.passengerIndex) === index).map((addon) => ({ ...addon, price: Number(addon.price) })),
      })),
      ticketIssued: false,
    };
  },

  /**
   * A stale unpaid booking may only be paid if none of its chosen seats were taken since its hold ran out,
   * and the flight still has room for its travellers.
   */
  async assertSeatsStillHeld(reference, connection = pool) {
    const [rows] = await connection.execute(
      `SELECT id, flight_schedule_id AS scheduleId, travel_date AS travelDate, return_schedule_id AS returnScheduleId,
              return_date AS returnDate, created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE AS fresh
       FROM bookings WHERE booking_reference = ? LIMIT 1`,
      [reference],
    );
    const booking = rows[0];
    if (!booking || Number(booking.fresh) || !booking.scheduleId) return;
    const [mine] = await connection.execute(
      "SELECT seat_number AS seat, return_seat_number AS returnSeat, passenger_type AS type FROM passengers WHERE booking_id = ?",
      [booking.id],
    );
    const seated = mine.filter((passenger) => passenger.type !== "INFANT").length;
    const checks = [[booking.scheduleId, booking.travelDate, "seat"], [booking.returnScheduleId, booking.returnDate, "returnSeat"]];
    for (const [scheduleId, date, key] of checks) {
      if (!scheduleId) continue;
      const [[schedule]] = await connection.execute("SELECT flight_number AS flightNumber, seat_capacity AS capacity FROM flight_schedules WHERE id = ?", [scheduleId]);
      if (schedule?.capacity !== null && schedule?.capacity !== undefined) {
        const others = await seatedCount(connection, scheduleId, date, booking.id);
        if (others + seated > Number(schedule.capacity)) {
          throw new HttpError(409, `The ${HOLD_MINUTES}-minute hold expired and ${schedule.flightNumber} has filled up. Please search again.`);
        }
      }
      const taken = new Set(await takenSeats(connection, scheduleId, date, booking.id));
      const lost = mine.map((passenger) => passenger[key]).filter((seat) => seat && taken.has(seat));
      if (lost.length) throw new HttpError(409, `The hold on seat ${lost.join(", ")} expired and it was taken. Please book again.`);
    }
  },

  /** Booking and payment state needed before talking to a payment gateway. */
  async paymentTarget(reference) {
    const [rows] = await pool.execute(
      `SELECT b.id, b.total_amount AS amount, b.currency, b.booking_status AS status,
              dp.provider, dp.payment_status AS paymentStatus,
              dp.transaction_reference AS transactionReference, dp.amount AS paymentAmount
       FROM bookings b
       LEFT JOIN demo_payments dp ON dp.booking_id = b.id
       WHERE b.booking_reference = ? AND b.is_demo = 1
       LIMIT 1`,
      [reference],
    );
    if (!rows.length) return null;
    const row = rows[0];
    return {
      ...row,
      amount: Number(row.amount),
      paymentAmount: row.paymentAmount === null ? null : Number(row.paymentAmount),
    };
  },

  /** Saves a new gateway attempt as the booking's pending payment, replacing any earlier unpaid attempt. */
  async recordGatewayStart(reference, { provider, transactionReference }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [bookingRows] = await connection.execute(
        `SELECT id, user_id AS userId, total_amount AS amount, currency, booking_status AS status
         FROM bookings
         WHERE booking_reference = ? AND is_demo = 1
         LIMIT 1
         FOR UPDATE`,
        [reference],
      );
      if (!bookingRows.length) throw new HttpError(404, "Demo booking not found.");
      const booking = bookingRows[0];
      if (booking.status !== "PENDING_PAYMENT") {
        throw new HttpError(409, "This booking is not waiting for payment.");
      }

      const [paymentRows] = await connection.execute(
        "SELECT payment_status AS paymentStatus FROM demo_payments WHERE booking_id = ? LIMIT 1 FOR UPDATE",
        [booking.id],
      );
      if (paymentRows[0]?.paymentStatus === "SUCCESS") {
        throw new HttpError(409, "This booking is already paid.");
      }

      if (paymentRows.length) {
        await connection.execute(
          `UPDATE demo_payments
           SET amount = ?, currency = ?, provider = ?, payment_status = 'PENDING', transaction_reference = ?
           WHERE booking_id = ?`,
          [booking.amount, booking.currency, provider, transactionReference, booking.id],
        );
      } else {
        await connection.execute(
          `INSERT INTO demo_payments (booking_id, amount, currency, provider, payment_status, transaction_reference)
           VALUES (?, ?, ?, ?, 'PENDING', ?)`,
          [booking.id, booking.amount, booking.currency, provider, transactionReference],
        );
      }
      await PaymentTransaction.start(connection, {
        bookingType: "flight",
        bookingId: booking.id,
        bookingReference: reference,
        userId: booking.userId,
        provider,
        amount: Number(booking.amount),
        currency: booking.currency,
        gatewayReference: transactionReference,
        transactionReference: provider === "simulated" ? transactionReference : null,
      });
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * Applies a verified gateway result to the attempt it belongs to. `outcome` is
   * `paid`, `pending` or `failed`; a paid attempt confirms the booking.
   */
  async settleGatewayPayment(reference, { provider, transactionReference, outcome, gatewayReference, reason = null }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [bookingRows] = await connection.execute(
        `SELECT id, user_id AS userId, total_amount AS amount, currency, booking_status AS status,
                flight_schedule_id AS scheduleId, return_schedule_id AS returnScheduleId
         FROM bookings WHERE booking_reference = ? AND is_demo = 1 LIMIT 1 FOR UPDATE`,
        [reference],
      );
      if (!bookingRows.length) throw new HttpError(404, "Demo booking not found.");
      const bookingId = bookingRows[0].id;
      const { userId, currency, status, scheduleId, returnScheduleId } = bookingRows[0];

      const [paymentRows] = await connection.execute(
        `SELECT provider, payment_status AS paymentStatus, transaction_reference AS transactionReference
         FROM demo_payments WHERE booking_id = ? LIMIT 1 FOR UPDATE`,
        [bookingId],
      );
      const payment = paymentRows[0];
      if (["SUCCESS", "REFUND_PENDING", "REFUNDED"].includes(payment?.paymentStatus)) {
        await connection.commit();
        return { outcome: "paid", booking: await this.getByReference(reference) };
      }
      if (!payment || payment.provider !== provider || payment.transactionReference !== transactionReference) {
        throw new HttpError(409, "A newer payment attempt replaced this one. Check the booking and try again.");
      }

      // Why a payment can't be used: the booking was cancelled, or its hold expired and the seats were resold.
      let unusable = null;
      if (outcome === "paid") {
        if (status === "CANCELLED") unusable = "This booking was cancelled before the payment completed.";
        else if (status === "PENDING_PAYMENT") {
          // Same schedule locks, in the same order, as a new booking, so nobody can take the seats meanwhile.
          const scheduleIds = [...new Set([scheduleId, returnScheduleId].filter(Boolean).map(Number))].sort((a, b) => a - b);
          if (scheduleIds.length) await connection.query("SELECT id FROM flight_schedules WHERE id IN (?) ORDER BY id FOR UPDATE", [scheduleIds]);
          try {
            await this.assertSeatsStillHeld(reference, connection);
          } catch (error) {
            if (!(error instanceof HttpError)) throw error;
            unusable = error.message;
          }
        }
        // Nothing was charged in the simulation, so it is simply refused; a gateway payment has to be refunded.
        if (unusable && provider === "simulated") throw new HttpError(409, unusable);
        await connection.execute(
          `UPDATE demo_payments SET payment_status = 'SUCCESS', transaction_reference = ?
           WHERE booking_id = ?`,
          [gatewayReference, bookingId],
        );
        if (!unusable) await confirmBooking(connection, bookingId);
      } else if ((outcome === "failed" || outcome === "cancelled") && payment.paymentStatus === "PENDING") {
        await connection.execute(
          "UPDATE demo_payments SET payment_status = ? WHERE booking_id = ?",
          [outcome === "failed" ? "FAILED" : "CANCELLED", bookingId],
        );
      }
      const ledgerStatus = { paid: "SUCCESS", failed: "FAILED", cancelled: "CANCELLED" }[outcome];
      if (outcome === "paid" || (ledgerStatus && payment.paymentStatus === "PENDING")) {
        await PaymentTransaction.settle(connection, {
          bookingType: "flight",
          bookingId,
          provider,
          attemptReference: transactionReference,
          status: ledgerStatus,
          finalReference: outcome === "paid" && provider !== "simulated" ? gatewayReference : null,
          reason,
        });
        if (unusable) {
          await connection.execute(
            "UPDATE bookings SET booking_status = 'CANCELLED', cancelled_at = NOW(), cancel_reason = ? WHERE id = ? AND booking_status <> 'CANCELLED'",
            [unusable.slice(0, 255), bookingId],
          );
          await refundLatePayment(connection, {
            bookingType: "flight",
            bookingId,
            bookingReference: reference,
            userId,
            amount: Number(bookingRows[0].amount),
            currency,
            reason: unusable,
          });
        } else {
          await Notification.create(connection, {
            userId,
            category: "payment",
            title: outcome === "paid" ? "Payment received — flight booking confirmed" : outcome === "failed" ? "Payment failed" : "Payment cancelled",
            body:
              outcome === "paid"
                ? `${currency} ${Number(bookingRows[0].amount).toLocaleString("en-US")} (simulated, no real money moved). Your Tripzo itinerary for ${reference} is ready.`
                : `Booking ${reference} is still waiting for payment. You can try again from the booking page.`,
            link: `/flights/booking/${reference}`,
          });
        }
      }
      await connection.commit();
      return { outcome, booking: await this.getByReference(reference) };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },
};

export default Booking;
