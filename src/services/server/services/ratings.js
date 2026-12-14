import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import { BOOKING_PATTERNS, serviceOfReference } from "./bookingLinks.js";
import { field, parse, z } from "../utils/validate.js";

/*
 * Customers rate a service they actually used: their own booking, once it is completed. One rating per
 * booking. Taxi ratings count towards the driver, hotel ratings towards the hotel, bus ratings towards the operator.
 */

const ratingSchema = z.object({
  bookingReference: z.string({ error: "Choose a booking." }).trim().toUpperCase(),
  rating: z.coerce.number({ error: "Choose 1 to 5 stars." }).int("Choose 1 to 5 stars.").min(1, "Choose 1 to 5 stars.").max(5, "Choose 1 to 5 stars."),
  comment: field.optionalText("The comment", 1000),
});

const COMPLETED = {
  flight: `SELECT b.id, NULL AS driverId, NULL AS hotelId, NULL AS operatorId FROM bookings b
           WHERE b.booking_reference = ? AND b.user_id = ? AND b.booking_status = 'COMPLETED'`,
  hotel: `SELECT r.id, NULL AS driverId, r.hotel_id AS hotelId, NULL AS operatorId FROM hotel_reservations r
          WHERE r.booking_reference = ? AND r.user_id = ? AND r.status = 'COMPLETED'`,
  taxi: `SELECT t.id, t.driver_id AS driverId, NULL AS hotelId, NULL AS operatorId FROM taxi_bookings t
         WHERE t.booking_reference = ? AND t.user_id = ? AND t.status = 'COMPLETED'`,
  bus: `SELECT bk.id, NULL AS driverId, NULL AS hotelId, b.operator_id AS operatorId FROM bus_bookings bk
        JOIN bus_schedules s ON s.id = bk.schedule_id JOIN buses b ON b.id = s.bus_id
        WHERE bk.booking_reference = ? AND bk.user_id = ? AND bk.status = 'COMPLETED'`,
};

export async function rateBooking(customerId, input) {
  const data = parse(ratingSchema, input);
  const service = serviceOfReference(data.bookingReference);
  if (!service || !BOOKING_PATTERNS[service].test(data.bookingReference)) throw new HttpError(404, "Booking not found.");
  const [rows] = await pool.execute(COMPLETED[service], [data.bookingReference, customerId]);
  if (!rows.length) throw new HttpError(409, "You can rate a booking once the trip or stay is completed.");
  const booking = rows[0];
  try {
    await pool.execute(
      `INSERT INTO service_ratings (booking_type, booking_id, booking_reference, user_id, rating, comment, driver_id, hotel_id, bus_operator_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [service, booking.id, data.bookingReference, customerId, data.rating, data.comment, booking.driverId, booking.hotelId, booking.operatorId],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw new HttpError(409, "You’ve already rated this booking.");
    throw error;
  }
  return { bookingReference: data.bookingReference, rating: data.rating, comment: data.comment };
}

/** The customer's ratings, keyed by booking reference, so booking lists can show "rate" or the stars given. */
export async function ratingsForUser(customerId) {
  const [rows] = await pool.execute(
    "SELECT booking_reference AS bookingReference, rating, comment, created_at AS createdAt FROM service_ratings WHERE user_id = ? ORDER BY id DESC",
    [customerId],
  );
  return rows.map((row) => ({ ...row, rating: Number(row.rating) }));
}

/** Ratings for the admin, newest first. */
export async function adminRatings() {
  const [rows] = await pool.execute(
    `SELECT sr.id, sr.booking_type AS bookingType, sr.booking_reference AS bookingReference, sr.rating, sr.comment, sr.created_at AS createdAt,
            u.full_name AS customerName, d.full_name AS driverName, h.name AS hotelName, o.name AS operatorName
     FROM service_ratings sr JOIN users u ON u.id = sr.user_id
     LEFT JOIN taxi_drivers d ON d.id = sr.driver_id LEFT JOIN hotels h ON h.id = sr.hotel_id LEFT JOIN bus_operators o ON o.id = sr.bus_operator_id
     ORDER BY sr.id DESC LIMIT 500`,
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), rating: Number(row.rating) }));
}
