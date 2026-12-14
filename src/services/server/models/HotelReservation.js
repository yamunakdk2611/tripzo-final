import { randomBytes } from "node:crypto";
import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Settings from "./Settings.js";
import { isIsoDate, todayInNepal } from "../../../lib/format.js";
import { priceTotals, roundMoney } from "../../../lib/pricing.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

/** Unpaid online reservations hold their rooms this long; after that the rooms are offered again. */
export const HOLD_MINUTES = 30;

/** SQL condition for a reservation that still occupies its rooms. */
export const holdsRooms = (alias) =>
  `(${alias}.status = 'CONFIRMED' OR (${alias}.status = 'PENDING' AND ${alias}.created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE))`;

/** Which ways to pay each hotel payment policy allows. */
export const PAYMENT_OPTIONS = {
  pay_at_hotel: ["pay_at_hotel", "full"],
  partial: ["deposit", "full"],
  full: ["full"],
};

export function calculateNights(checkIn, checkOut) {
  if (!isIsoDate(checkIn) || !isIsoDate(checkOut)) return 0;
  const difference = new Date(`${checkOut}T00:00:00Z`) - new Date(`${checkIn}T00:00:00Z`);
  return Math.round(difference / 86400000);
}

const positiveInt = (value, fallback = null) => {
  const number = Number(value ?? fallback);
  return Number.isSafeInteger(number) ? number : NaN;
};

function validate(input) {
  const hotelId = positiveInt(input.hotelId);
  const roomId = positiveInt(input.roomId);
  const guestName = String(input.guestName || "").trim().replace(/\s+/g, " ");
  const guestEmail = String(input.guestEmail || "").trim().toLowerCase();
  const guestPhone = String(input.guestPhone || "").trim();
  const specialRequests = String(input.specialRequests || "").trim().slice(0, 500);
  const adults = positiveInt(input.adults, input.guests ?? 1);
  const children = positiveInt(input.children, 0);
  const rooms = positiveInt(input.rooms, 1);
  const paymentOption = String(input.paymentOption || "pay_at_hotel");
  const { checkIn, checkOut } = input;

  if (!(hotelId > 0) || !(roomId > 0)) throw new HttpError(400, "Select a hotel room to reserve.");
  if (guestName.length < 2 || guestName.length > 180) throw new HttpError(400, "Enter the guest name (2–180 characters).");
  if (guestEmail.length > 254 || !EMAIL.test(guestEmail)) throw new HttpError(400, "Enter a valid guest email address.");
  if (!PHONE.test(guestPhone)) throw new HttpError(400, "Enter a valid guest phone number.");
  const nights = calculateNights(checkIn, checkOut);
  if (nights <= 0) throw new HttpError(400, "Check-out must be after check-in.");
  if (nights > 60) throw new HttpError(400, "Reservations can be at most 60 nights.");
  if (checkIn < todayInNepal()) throw new HttpError(400, "Check-in must be today or a future date.");
  if (!(adults >= 1 && adults <= 40)) throw new HttpError(400, "Enter between 1 and 40 adults.");
  if (!(children >= 0 && children <= 20)) throw new HttpError(400, "Enter between 0 and 20 children.");
  if (!(rooms >= 1 && rooms <= 20)) throw new HttpError(400, "Select between 1 and 20 rooms.");
  if (!["pay_at_hotel", "deposit", "full"].includes(paymentOption)) throw new HttpError(400, "Choose how you want to pay.");

  return { hotelId, roomId, guestName, guestEmail, guestPhone, specialRequests, adults, children, rooms, nights, checkIn, checkOut, paymentOption };
}

/**
 * Rooms already held for the dates. Always called inside a transaction after the room row is locked; the
 * locking read sees reservations committed while this transaction waited, which a plain SELECT (reading
 * an older REPEATABLE READ snapshot) can miss.
 */
async function availableRooms(connection, roomId, checkIn, checkOut, excludeId = 0) {
  const [rows] = await connection.execute(
    `SELECT COALESCE(SUM(r.room_count), 0) AS booked
     FROM hotel_reservations r
     WHERE r.room_id = ? AND r.id <> ? AND ${holdsRooms("r")} AND r.check_in < ? AND r.check_out > ?
     LOCK IN SHARE MODE`,
    [roomId, excludeId, checkOut, checkIn],
  );
  return Number(rows[0].booked || 0);
}

/** The amount to collect online now for a chosen payment option. */
export function amountDueNow(total, paymentOption, prepaymentPercent) {
  if (paymentOption === "pay_at_hotel") return 0;
  if (paymentOption === "deposit") return roundMoney((total * Number(prepaymentPercent || 0)) / 100);
  return total;
}

const HotelReservation = {
  async create(input, customerId = null) {
    const data = validate(input || {});
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [roomRows] = await connection.execute(
        `SELECT r.id, r.capacity, r.price_per_night AS pricePerNight, r.currency, r.total_rooms AS totalRooms,
                h.payment_policy AS paymentPolicy, h.prepayment_percent AS prepaymentPercent
         FROM hotel_rooms r JOIN hotels h ON h.id = r.hotel_id AND h.status = 'active'
         WHERE r.id = ? AND r.hotel_id = ? AND r.status = 'active'
         FOR UPDATE`,
        [data.roomId, data.hotelId],
      );
      if (!roomRows.length) throw new HttpError(404, "Selected room was not found.");
      const room = roomRows[0];

      const guests = data.adults + data.children;
      if (guests > Number(room.capacity) * data.rooms) {
        throw new HttpError(400, `The selected rooms sleep up to ${Number(room.capacity) * data.rooms} guests.`);
      }
      const booked = await availableRooms(connection, data.roomId, data.checkIn, data.checkOut);
      if (Number(room.totalRooms) - booked < data.rooms) throw new HttpError(409, "This room is no longer available for these dates.");

      const allowed = PAYMENT_OPTIONS[room.paymentPolicy] || PAYMENT_OPTIONS.pay_at_hotel;
      if (!allowed.includes(data.paymentOption)) throw new HttpError(400, "This hotel doesn’t accept that payment option.");
      if (data.paymentOption === "deposit" && !(Number(room.prepaymentPercent) > 0)) {
        throw new HttpError(409, "This hotel’s prepayment amount isn’t set. Choose full payment.");
      }

      const pricePerNight = Number(room.pricePerNight);
      const pricing = await Settings.servicePricing("hotel", connection);
      const totals = priceTotals(pricePerNight * data.nights * data.rooms, pricing);
      const dueNow = amountDueNow(totals.total, data.paymentOption, room.prepaymentPercent);
      const reference = `HTL-${randomBytes(12).toString("hex").toUpperCase()}`;
      const status = dueNow > 0 ? "PENDING" : "CONFIRMED";

      await connection.execute(
        `INSERT INTO hotel_reservations (
           hotel_id, room_id, guest_name, guest_email, guest_phone, check_in, check_out, guests, adults, children,
           room_count, nights, price_per_night, subtotal, discount_amount, tax_amount, service_fee, total_amount,
           amount_due_now, currency, booking_reference, payment_method, payment_status, status, special_requests, user_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
        [
          data.hotelId, data.roomId, data.guestName, data.guestEmail, data.guestPhone, data.checkIn, data.checkOut,
          guests, data.adults, data.children, data.rooms, data.nights, pricePerNight, totals.subtotal, totals.discount,
          totals.tax, totals.serviceFee, totals.total, dueNow, room.currency, reference,
          data.paymentOption === "pay_at_hotel" ? "cash" : "online", status, data.specialRequests || null, customerId,
        ],
      );
      await connection.commit();
      return this.getByReference(reference);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  async getByReference(reference) {
    const [rows] = await pool.execute(
      `SELECT r.booking_reference AS bookingReference, r.guest_name AS guestName, r.guest_email AS guestEmail,
              r.guest_phone AS guestPhone, r.check_in AS checkIn, r.check_out AS checkOut, r.guests, r.adults, r.children,
              r.room_count AS rooms, r.nights, r.price_per_night AS pricePerNight, r.subtotal, r.discount_amount AS discount,
              r.tax_amount AS tax, r.service_fee AS serviceFee, r.total_amount AS totalAmount, r.amount_due_now AS amountDueNow,
              r.amount_paid AS amountPaid, r.currency, r.payment_method AS paymentMethod, r.payment_status AS paymentStatus,
              r.status, r.special_requests AS specialRequests, r.created_at AS createdAt,
              h.id AS hotelId, h.slug AS hotelSlug, h.name AS hotelName, h.address AS hotelAddress, h.city AS hotelCity,
              h.phone AS hotelPhone, h.email AS hotelEmail, h.image_url AS hotelImage, h.star_rating AS starRating,
              TIME_FORMAT(h.check_in_time, '%H:%i') AS checkInTime, TIME_FORMAT(h.check_out_time, '%H:%i') AS checkOutTime,
              h.cancellation_policy AS cancellationPolicy, h.free_cancellation_hours AS freeCancellationHours,
              room.room_name AS roomName, room.room_type AS roomType, room.bed_type AS bedType,
              sp.provider AS paymentProvider, sp.payment_status AS gatewayStatus
       FROM hotel_reservations r
       JOIN hotels h ON h.id = r.hotel_id
       JOIN hotel_rooms room ON room.id = r.room_id
       LEFT JOIN service_payments sp ON sp.booking_type = 'hotel' AND sp.booking_id = r.id
       WHERE r.booking_reference = ? LIMIT 1`,
      [reference],
    );
    if (!rows.length) return null;
    const booking = rows[0];
    for (const key of ["guests", "adults", "children", "rooms", "nights", "starRating", "freeCancellationHours"]) {
      booking[key] = booking[key] === null ? null : Number(booking[key]);
    }
    for (const key of ["pricePerNight", "subtotal", "discount", "tax", "serviceFee", "totalAmount", "amountDueNow", "amountPaid"]) {
      booking[key] = Number(booking[key]);
    }
    booking.balanceDue = roundMoney(Math.max(0, booking.totalAmount - booking.amountPaid));
    booking.holdExpired = booking.status === "PENDING" && Date.now() - new Date(booking.createdAt).getTime() > HOLD_MINUTES * 60000;
    return booking;
  },

  /** A stale unpaid reservation may only be paid if its rooms are still free. */
  async assertRoomsStillHeld(connection, reservationId) {
    const [rows] = await connection.execute(
      `SELECT room_id AS roomId, room_count AS rooms, check_in AS checkIn, check_out AS checkOut,
              created_at >= NOW() - INTERVAL ${HOLD_MINUTES} MINUTE AS fresh
       FROM hotel_reservations WHERE id = ?`,
      [reservationId],
    );
    const reservation = rows[0];
    if (!reservation || Number(reservation.fresh)) return;
    const [roomRows] = await connection.execute("SELECT total_rooms AS totalRooms FROM hotel_rooms WHERE id = ? FOR UPDATE", [reservation.roomId]);
    const booked = await availableRooms(connection, reservation.roomId, reservation.checkIn, reservation.checkOut, reservationId);
    if (Number(roomRows[0]?.totalRooms || 0) - booked < Number(reservation.rooms)) {
      throw new HttpError(409, "The hold on this room expired and it has since been booked. Please start a new reservation.");
    }
  },

  /** The customer who made the reservation: undefined when there is no such reservation, null for a guest one. */
  async ownerId(reference) {
    const [rows] = await pool.execute("SELECT user_id AS userId FROM hotel_reservations WHERE booking_reference = ? LIMIT 1", [reference]);
    if (!rows.length) return undefined;
    return rows[0].userId === null ? null : Number(rows[0].userId);
  },
};

export default HotelReservation;
