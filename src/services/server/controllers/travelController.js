import pool from '../db.js';
import Hotel from '../models/Hotel.js';
import HotelReservation from '../models/HotelReservation.js';
import TaxiBooking, { mapRoute, ROUTE_COLUMNS } from '../models/TaxiBooking.js';
import HttpError from '../utils/HttpError.js';

const send = (handler, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: await handler(req) });
  } catch (error) {
    next(error);
  }
};

const reference = (pattern, notFound) => (req) => {
  const value = String(req.params.reference || '').trim().toUpperCase();
  if (!pattern.test(value)) throw new HttpError(404, notFound);
  return value;
};

const hotelReference = reference(/^HTL-[A-F0-9]{24}$/, 'Hotel booking not found.');

/* ---------- Hotels ---------- */

export const getHotelCities = send(() => Hotel.cities());
export const getHotels = send((req) => Hotel.list(req.query));
export const getHotelById = send((req) => Hotel.detail(req.params.hotelId, req.query));
export const getHotelRooms = send(async (req) => (await Hotel.detail(req.params.hotelId)).rooms);
export const getHotelAvailability = send(async (req) => {
  const hotel = await Hotel.detail(req.params.hotelId, req.query);
  if (!hotel.stay.dated) throw new HttpError(400, 'Choose valid check-in and check-out dates.');
  return hotel.rooms.filter((room) => room.bookable);
});

export const createHotelReservation = send((req) => HotelReservation.create(req.body, req.customer.id), 201);

/** Reservations belong to the signed-in customer who made them; anyone else gets a plain "not found". */
export const getHotelReservation = send(async (req) => {
  const value = hotelReference(req);
  const owner = await HotelReservation.ownerId(value);
  if (owner === undefined || owner !== req.customer.id) throw new HttpError(404, 'Hotel booking not found.');
  return HotelReservation.getByReference(value);
});

/* ---------- Taxis ---------- */

export const getTaxiRoutes = send(() => TaxiBooking.routes());
export const getTaxiVehicles = send(() => TaxiBooking.vehicles());

export const getTaxiRouteBySlug = send(async (req) => {
  const slug = String(req.params.slug || '').trim();
  if (!slug) throw new HttpError(400, 'Invalid taxi route.');
  const [rows] = await pool.execute(`SELECT ${ROUTE_COLUMNS} FROM taxi_routes WHERE status = 'active' AND slug = ? LIMIT 1`, [slug]);
  if (!rows.length) throw new HttpError(404, 'Taxi route not found.');
  return mapRoute(rows[0]);
});
