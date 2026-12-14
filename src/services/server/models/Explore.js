import pool from "../db.js";
import { nowTimeInNepal, todayInNepal } from "../../../lib/format.js";

const nepalNow = () => `${todayInNepal()} ${nowTimeInNepal()}:00`;

// A flight schedule that still has operating dates ahead and at least one bookable (published) fare.
// Unverified fares are only estimates, so they don't make a route bookable. The flight search re-checks
// the exact date, weekday and fare validity before anything is offered.
const FLIGHT_SCHEDULE_OPEN = `
  fs.schedule_status = 'scheduled'
  AND COALESCE(fs.effective_until, DATE(fs.departure_at)) >= ?
  AND EXISTS (
    SELECT 1 FROM fares f
    WHERE f.flight_schedule_id = fs.id AND f.fare_status = 'published' AND f.amount > 0
      AND (f.valid_until IS NULL OR f.valid_until > ?)
  )`;

// The same conditions the bus search applies, so every route shown here returns departures.
const BUS_JOINS = `JOIN bus_routes r ON r.id = s.route_id AND r.status = 'active'
  JOIN buses b ON b.id = s.bus_id AND b.status = 'active'
  JOIN bus_operators o ON o.id = b.operator_id AND o.status = 'active'`;
const BUS_DEPARTURE_OPEN = "s.schedule_status = 'scheduled' AND s.departure_at > ?";

const Explore = {
  /** Active destinations, with what Tripzo can currently book there, based on live inventory. */
  async destinations() {
    const today = todayInNepal();
    const now = nepalNow();
    const [rows] = await pool.query(
      `SELECT d.slug, d.name, d.region, d.summary, d.source_url AS sourceUrl, d.best_time AS bestTime, d.image_url AS imageUrl, d.image_alt AS imageAlt,
              d.image_credit AS imageCredit, d.image_source_url AS imageSourceUrl,
              a.iata_code AS airportCode, a.city AS airportCity,
              (SELECT COUNT(*) FROM flight_schedules fs
                 JOIN airlines al ON al.id = fs.airline_id AND al.is_active = 1
                 JOIN airports dep ON dep.id = fs.departure_airport_id AND dep.is_active = 1
               WHERE fs.arrival_airport_id = a.id AND ${FLIGHT_SCHEDULE_OPEN}) AS flightSchedules,
              d.hotel_city AS hotelCity,
              (SELECT COUNT(*) FROM hotels h
               WHERE d.hotel_city IS NOT NULL AND h.city = d.hotel_city AND h.status = 'active'
                 AND EXISTS (SELECT 1 FROM hotel_rooms r WHERE r.hotel_id = h.id AND r.status = 'active')) AS hotels,
              d.bus_city AS busCity,
              (SELECT COUNT(*) FROM bus_schedules s ${BUS_JOINS}
               WHERE d.bus_city IS NOT NULL AND r.destination_city = d.bus_city AND ${BUS_DEPARTURE_OPEN}) AS busDepartures
       FROM destinations d
       LEFT JOIN airports a ON a.iata_code = d.airport_code AND a.is_active = 1
       WHERE d.status = 'active' AND d.is_featured = 1
       ORDER BY d.sort_order, d.name
       LIMIT 24`,
      [today, now, now],
    );
    return rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      region: row.region,
      summary: row.summary,
      sourceUrl: row.sourceUrl,
      bestTime: row.bestTime,
      image: row.imageUrl
        ? { url: row.imageUrl, alt: row.imageAlt || "", credit: row.imageCredit, sourceUrl: row.imageSourceUrl }
        : null,
      airport: row.airportCode ? { code: row.airportCode, city: row.airportCity, schedules: Number(row.flightSchedules) } : null,
      hotels: row.hotelCity ? { city: row.hotelCity, count: Number(row.hotels) } : null,
      buses: row.busCity ? { city: row.busCity, departures: Number(row.busDepartures) } : null,
    }));
  },

  /** City pairs with flights or bus/jeep departures that can be booked now, busiest first. */
  async popularRoutes() {
    const today = todayInNepal();
    const now = nepalNow();
    const [flights] = await pool.query(
      `SELECT dep.iata_code AS fromCode, dep.city AS fromCity, arr.iata_code AS toCode, arr.city AS toCity,
              COUNT(*) AS schedules, COUNT(DISTINCT fs.airline_id) AS airlines
       FROM flight_schedules fs
       JOIN airlines al ON al.id = fs.airline_id AND al.is_active = 1
       JOIN airports dep ON dep.id = fs.departure_airport_id AND dep.is_active = 1
       JOIN airports arr ON arr.id = fs.arrival_airport_id AND arr.is_active = 1
       WHERE ${FLIGHT_SCHEDULE_OPEN}
       GROUP BY dep.iata_code, dep.city, arr.iata_code, arr.city
       ORDER BY schedules DESC, dep.city, arr.city
       LIMIT 6`,
      [today, now],
    );
    const [buses] = await pool.query(
      `SELECT r.origin_city AS fromCity, r.destination_city AS toCity, COUNT(*) AS departures,
              MIN(s.fare) AS fromFare, MIN(s.currency) AS currency, DATE_FORMAT(MIN(s.departure_at), '%Y-%m-%d') AS nextDate
       FROM bus_schedules s ${BUS_JOINS}
       WHERE ${BUS_DEPARTURE_OPEN}
       GROUP BY r.origin_city, r.destination_city
       ORDER BY departures DESC, r.origin_city, r.destination_city
       LIMIT 6`,
      [now],
    );
    return {
      flights: flights.map((row) => ({ ...row, schedules: Number(row.schedules), airlines: Number(row.airlines) })),
      buses: buses.map((row) => ({
        fromCity: row.fromCity,
        toCity: row.toCity,
        departures: Number(row.departures),
        fromFare: row.fromFare === null ? null : Number(row.fromFare),
        currency: row.currency,
        nextDate: row.nextDate,
      })),
    };
  },
};

export default Explore;
