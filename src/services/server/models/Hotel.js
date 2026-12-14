import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import { calculateNights, holdsRooms, PAYMENT_OPTIONS } from "./HotelReservation.js";
import { todayInNepal } from "../../../lib/format.js";

const num = (value) => (value === null || value === undefined ? null : Number(value));

const HOTEL_COLUMNS = `h.id, h.name, h.slug, h.description, h.address, h.city, h.country, h.star_rating AS starRating,
  h.rating, h.image_url AS imageUrl, h.latitude, h.longitude, h.phone, h.email, h.website,
  h.property_type AS propertyType, h.distance_from_center_km AS distanceFromCenterKm,
  TIME_FORMAT(h.check_in_time, '%H:%i') AS checkInTime, TIME_FORMAT(h.check_out_time, '%H:%i') AS checkOutTime,
  h.cancellation_policy AS cancellationPolicy, h.free_cancellation_hours AS freeCancellationHours,
  h.payment_policy AS paymentPolicy, h.prepayment_percent AS prepaymentPercent`;

function mapHotel(row) {
  return {
    ...row,
    id: Number(row.id),
    starRating: num(row.starRating),
    rating: num(row.rating),
    latitude: num(row.latitude),
    longitude: num(row.longitude),
    distanceFromCenterKm: num(row.distanceFromCenterKm),
    freeCancellationHours: num(row.freeCancellationHours),
    prepaymentPercent: num(row.prepaymentPercent),
    paymentOptions: PAYMENT_OPTIONS[row.paymentPolicy] || PAYMENT_OPTIONS.pay_at_hotel,
  };
}

/** Stay search: dates are optional; when given, prices and availability are for that stay. */
export function stayQuery(query = {}) {
  const checkIn = String(query.checkIn || "");
  const checkOut = String(query.checkOut || "");
  const nights = calculateNights(checkIn, checkOut);
  const rooms = Math.min(20, Math.max(1, Number(query.rooms) || 1));
  const adults = Math.min(40, Math.max(1, Number(query.adults ?? query.guests) || 1));
  const children = Math.min(20, Math.max(0, Number(query.children) || 0));
  const dated = nights > 0 && nights <= 60 && checkIn >= todayInNepal();
  return { checkIn, checkOut, nights: dated ? nights : 0, dated, rooms, adults, children, guests: adults + children };
}

async function roomAvailability(hotelIds, stay) {
  if (!hotelIds.length) return [];
  const [rows] = await pool.query(
    `SELECT r.id, r.hotel_id AS hotelId, r.room_name AS roomName, r.room_type AS roomType, r.description, r.capacity,
            r.bed_type AS bedType, r.beds, r.price_per_night AS pricePerNight, r.currency, r.total_rooms AS totalRooms,
            r.total_rooms - COALESCE((
              SELECT SUM(b.room_count) FROM hotel_reservations b
              WHERE b.room_id = r.id AND ${holdsRooms("b")} AND b.check_in < ? AND b.check_out > ?
            ), 0) AS availableRooms
     FROM hotel_rooms r
     WHERE r.hotel_id IN (?) AND r.status = 'active'
     ORDER BY r.price_per_night, r.id`,
    [stay.dated ? stay.checkOut : "1000-01-01", stay.dated ? stay.checkIn : "1000-01-01", hotelIds],
  );
  return rows.map((room) => {
    const availableRooms = Math.max(0, Number(room.availableRooms));
    const capacity = Number(room.capacity);
    const pricePerNight = Number(room.pricePerNight);
    return {
      ...room,
      id: Number(room.id),
      hotelId: Number(room.hotelId),
      capacity,
      pricePerNight,
      totalRooms: Number(room.totalRooms),
      availableRooms,
      fits: capacity * stay.rooms >= stay.guests,
      bookable: availableRooms >= stay.rooms && capacity * stay.rooms >= stay.guests,
      nights: stay.nights,
      totalPrice: stay.dated ? pricePerNight * stay.nights * stay.rooms : null,
    };
  });
}

async function byHotel(sql, hotelIds) {
  if (!hotelIds.length) return new Map();
  const [rows] = await pool.query(sql, [hotelIds]);
  const map = new Map();
  for (const row of rows) map.set(Number(row.hotelId), [...(map.get(Number(row.hotelId)) || []), row]);
  return map;
}

const Hotel = {
  async cities() {
    const [rows] = await pool.execute(
      `SELECT h.city, COUNT(*) AS hotels FROM hotels h WHERE h.status = 'active'
       AND EXISTS (SELECT 1 FROM hotel_rooms r WHERE r.hotel_id = h.id AND r.status = 'active')
       GROUP BY h.city ORDER BY h.city`,
    );
    return rows.map((row) => ({ city: row.city, hotels: Number(row.hotels) }));
  },

  async list(query = {}) {
    const stay = stayQuery(query);
    const city = String(query.city || "").trim().slice(0, 100);
    const search = String(query.search || "").trim().slice(0, 100);
    const conditions = ["h.status = 'active'"];
    const params = [];
    if (city) {
      conditions.push("LOWER(h.city) = LOWER(?)");
      params.push(city);
    }
    if (search) {
      conditions.push("(h.name LIKE ? OR h.city LIKE ? OR h.address LIKE ?)");
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    const [rows] = await pool.execute(
      `SELECT ${HOTEL_COLUMNS} FROM hotels h WHERE ${conditions.join(" AND ")} ORDER BY h.rating DESC, h.name`,
      params,
    );
    const hotels = rows.map(mapHotel);
    const ids = hotels.map((hotel) => hotel.id);
    const [rooms, amenities, images] = await Promise.all([
      roomAvailability(ids, stay),
      byHotel("SELECT hotel_id AS hotelId, amenity_name AS name FROM hotel_amenities WHERE hotel_id IN (?) ORDER BY amenity_name", ids),
      byHotel("SELECT hotel_id AS hotelId, image_url AS imageUrl, alt_text AS altText, is_primary AS isPrimary FROM hotel_images WHERE hotel_id IN (?) ORDER BY sort_order, id", ids),
    ]);

    return hotels
      .map((hotel) => {
        const hotelRooms = rooms.filter((room) => room.hotelId === hotel.id);
        if (!hotelRooms.length) return null;
        const candidates = hotelRooms.filter((room) => (stay.dated ? room.bookable : room.fits));
        const cheapest = candidates[0] || null;
        const gallery = images.get(hotel.id) || [];
        return {
          ...hotel,
          imageUrl: gallery.find((image) => Number(image.isPrimary))?.imageUrl || hotel.imageUrl || gallery[0]?.imageUrl || null,
          amenities: (amenities.get(hotel.id) || []).map((item) => item.name),
          roomCount: hotelRooms.length,
          startingPrice: hotelRooms[0].pricePerNight,
          currency: hotelRooms[0].currency,
          available: Boolean(cheapest),
          roomsLeft: stay.dated ? candidates.reduce((sum, room) => sum + room.availableRooms, 0) : null,
          pricePerNight: cheapest?.pricePerNight ?? null,
          stayTotal: cheapest?.totalPrice ?? null,
          nights: stay.nights,
        };
      })
      .filter(Boolean);
  },

  async detail(slugOrId, query = {}) {
    const param = String(slugOrId || "").trim();
    const numericId = /^\d+$/.test(param) ? Number(param) : 0;
    const [rows] = await pool.execute(
      `SELECT ${HOTEL_COLUMNS} FROM hotels h WHERE (h.id = ? OR h.slug = ?) AND h.status = 'active' LIMIT 1`,
      [numericId, param],
    );
    if (!rows.length) throw new HttpError(404, "Hotel not found.");
    const hotel = mapHotel(rows[0]);
    const stay = stayQuery(query);
    const [[images], [amenities], [nearbyPlaces], rooms] = await Promise.all([
      pool.execute("SELECT id, image_url AS imageUrl, alt_text AS altText, is_primary AS isPrimary FROM hotel_images WHERE hotel_id = ? ORDER BY sort_order, id", [hotel.id]),
      pool.execute("SELECT id, amenity_name AS name FROM hotel_amenities WHERE hotel_id = ? ORDER BY amenity_name", [hotel.id]),
      pool.execute(
        "SELECT id, name, category, distance_km AS distanceKm, estimated_minutes AS estimatedMinutes FROM hotel_nearby_places WHERE hotel_id = ? ORDER BY distance_km, name",
        [hotel.id],
      ),
      roomAvailability([hotel.id], stay),
    ]);
    const primary = images.find((image) => Number(image.isPrimary));
    const gallery = primary ? [primary, ...images.filter((image) => image !== primary)] : images;
    if (hotel.imageUrl && !gallery.some((image) => image.imageUrl === hotel.imageUrl)) gallery.unshift({ id: 0, imageUrl: hotel.imageUrl, altText: hotel.name });
    return {
      ...hotel,
      imageUrl: gallery[0]?.imageUrl || null,
      images: gallery,
      amenities,
      nearbyPlaces: nearbyPlaces.map((place) => ({ ...place, distanceKm: num(place.distanceKm), estimatedMinutes: num(place.estimatedMinutes) })),
      rooms,
      startingPrice: rooms[0]?.pricePerNight ?? null,
      currency: rooms[0]?.currency || "NPR",
      stay,
    };
  },
};

export default Hotel;
