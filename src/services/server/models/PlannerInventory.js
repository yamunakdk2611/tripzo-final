import pool from "../db.js";
import Flight from "./Flight.js";
import Hotel from "./Hotel.js";
import { addDays, nowTimeInNepal, todayInNepal } from "../../../lib/format.js";

const nepalNow = () => `${todayInNepal()} ${nowTimeInNepal()}:00`;
const HOTELS_PER_CITY = 4;

/** A place the traveller typed, matched to a Tripzo destination and airport when one exists. */
async function resolvePlace(name) {
  const text = String(name || "").trim();
  if (!text) return { name: "", cities: [], airportCode: null, destination: null };
  const [rows] = await pool.query(
    `SELECT d.slug, d.name, d.region, d.summary, d.source_url AS sourceUrl, d.hotel_city AS hotelCity,
            d.bus_city AS busCity, d.airport_code AS airportCode
     FROM destinations d
     WHERE d.status = 'active'
       AND (LOWER(d.name) = LOWER(?) OR d.slug = LOWER(?) OR LOWER(d.hotel_city) = LOWER(?) OR LOWER(d.bus_city) = LOWER(?)
            OR LOWER(d.name) LIKE CONCAT(LOWER(?), ' %'))
     ORDER BY LOWER(d.name) = LOWER(?) DESC, d.sort_order
     LIMIT 1`,
    [text, text, text, text, text, text],
  );
  const destination = rows[0] || null;
  const [airports] = await pool.query(
    `SELECT iata_code AS code FROM airports
     WHERE is_active = 1 AND (iata_code = UPPER(?) OR LOWER(city) = LOWER(?) OR iata_code = ?)
     ORDER BY iata_code = ? DESC LIMIT 1`,
    [text, text, destination?.airportCode || "", destination?.airportCode || ""],
  );
  const cities = [...new Set([text, destination?.name, destination?.hotelCity, destination?.busCity].filter(Boolean).map((city) => city.toLowerCase()))];
  return {
    name: text,
    cities,
    airportCode: airports[0]?.code || null,
    destination: destination
      ? { slug: destination.slug, name: destination.name, region: destination.region, summary: destination.summary, sourceUrl: destination.sourceUrl }
      : null,
  };
}

async function hotelsIn(cities, { checkIn, checkOut, guests }) {
  const query = checkIn ? { checkIn, checkOut, adults: guests } : { adults: guests };
  const lists = await Promise.all(cities.map((city) => Hotel.list({ ...query, city })));
  const seen = new Set();
  return lists
    .flatMap((list) => list.slice(0, HOTELS_PER_CITY))
    .filter((hotel) => !seen.has(hotel.id) && seen.add(hotel.id))
    .map((hotel) => ({
      id: hotel.id,
      name: hotel.name,
      city: hotel.city,
      starRating: hotel.starRating,
      rating: hotel.rating,
      propertyType: hotel.propertyType,
      pricePerNight: hotel.pricePerNight ?? hotel.startingPrice,
      currency: hotel.currency,
      availableForDates: checkIn ? hotel.available : null,
      imageUrl: hotel.imageUrl,
      href: `/stays/${encodeURIComponent(hotel.slug || hotel.id)}?${new URLSearchParams({
        ...(checkIn ? { checkIn, checkOut } : {}),
        guests: String(guests),
      })}`,
    }));
}

async function busRoutes(fromCities, toCities, { date, passengers }) {
  if (!fromCities.length || !toCities.length) return [];
  const [rows] = await pool.query(
    `SELECT r.origin_city AS fromCity, r.destination_city AS toCity, COUNT(*) AS departures,
            MIN(s.fare) AS fromFare, MIN(s.currency) AS currency,
            DATE_FORMAT(MIN(s.departure_at), '%Y-%m-%d') AS nextDate,
            ROUND(AVG(TIMESTAMPDIFF(MINUTE, s.departure_at, s.arrival_at))) AS typicalMinutes,
            SUM(DATE(s.departure_at) = ?) AS onDate
     FROM bus_schedules s
     JOIN bus_routes r ON r.id = s.route_id AND r.status = 'active'
     JOIN buses b ON b.id = s.bus_id AND b.status = 'active'
     JOIN bus_operators o ON o.id = b.operator_id AND o.status = 'active'
     WHERE s.schedule_status = 'scheduled' AND s.departure_at > ?
       AND LOWER(r.origin_city) IN (?) AND LOWER(r.destination_city) IN (?)
     GROUP BY r.origin_city, r.destination_city
     LIMIT 4`,
    [date || null, nepalNow(), fromCities, toCities],
  );
  return rows.map((row) => {
    const searchDate = date && Number(row.onDate) > 0 ? date : row.nextDate;
    return {
      ref: `bus:${row.fromCity}>${row.toCity}`,
      fromCity: row.fromCity,
      toCity: row.toCity,
      upcomingDepartures: Number(row.departures),
      departuresOnTravelDate: date ? Number(row.onDate) : null,
      fromFare: row.fromFare === null ? null : Number(row.fromFare),
      currency: row.currency,
      nextDate: row.nextDate,
      typicalMinutes: row.typicalMinutes === null ? null : Number(row.typicalMinutes),
      href: `/buses?${new URLSearchParams({ from: row.fromCity, to: row.toCity, date: searchDate, passengers: String(passengers) })}`,
    };
  });
}

async function flightRoute(fromCode, toCode, { date, travelers }) {
  if (!fromCode || !toCode || fromCode === toCode) return null;
  const today = todayInNepal();
  const [[summary]] = await pool.query(
    `SELECT dep.city AS fromCity, arr.city AS toCity, COUNT(*) AS schedules, MIN(f.amount) AS lowestFare, MIN(f.currency) AS currency
     FROM flight_schedules fs
     JOIN airlines al ON al.id = fs.airline_id AND al.is_active = 1
     JOIN airports dep ON dep.id = fs.departure_airport_id AND dep.is_active = 1
     JOIN airports arr ON arr.id = fs.arrival_airport_id AND arr.is_active = 1
     JOIN fares f ON f.flight_schedule_id = fs.id AND f.fare_status = 'published' AND f.amount > 0
       AND (f.valid_until IS NULL OR f.valid_until > ?)
     WHERE dep.iata_code = ? AND arr.iata_code = ? AND fs.schedule_status = 'scheduled'
       AND COALESCE(fs.effective_until, DATE(fs.departure_at)) >= ?
     GROUP BY dep.city, arr.city`,
    [nepalNow(), fromCode, toCode, today],
  );
  if (!summary) return null;
  const onDate = date
    ? (await Flight.search({ from: fromCode, to: toCode, date }))
        .filter((flight) => flight.lowestFare)
        .slice(0, 5)
        .map((flight) => ({
          flightNumber: flight.flightNumber,
          airline: flight.airline,
          departs: flight.dep,
          arrives: flight.arr,
          minutes: flight.mins,
          fare: flight.lowestFare.price,
          currency: flight.lowestFare.currency,
          seatsLeft: flight.seatsAvailable,
        }))
    : null;
  return {
    ref: `flight:${fromCode}>${toCode}`,
    fromCode,
    toCode,
    fromCity: summary.fromCity,
    toCity: summary.toCity,
    schedules: Number(summary.schedules),
    lowestPublishedFare: Number(summary.lowestFare),
    currency: summary.currency,
    flightsOnTravelDate: onDate,
    href: `/flights?${new URLSearchParams({ from: fromCode, to: toCode, ...(date ? { date } : {}), adults: String(travelers) })}`,
  };
}

async function taxiRoutes(originName, destinationCities) {
  const places = [originName.toLowerCase(), ...destinationCities].filter(Boolean);
  if (!places.length) return [];
  const likes = places.map(() => "(LOWER(pickup_location) LIKE ? OR LOWER(destination) LIKE ?)").join(" OR ");
  const [rows] = await pool.query(
    `SELECT id, slug, pickup_location AS pickupLocation, destination, fare, currency, estimated_minutes AS estimatedMinutes,
            vehicle_type AS vehicleType, max_passengers AS maxPassengers
     FROM taxi_routes WHERE status = 'active' AND (${likes})
     ORDER BY pickup_location, destination LIMIT 6`,
    places.flatMap((place) => [`%${place}%`, `%${place}%`]),
  );
  return rows.map((row) => ({
    ref: `taxi:${Number(row.id)}`,
    id: Number(row.id),
    pickupLocation: row.pickupLocation,
    destination: row.destination,
    fare: Number(row.fare),
    currency: row.currency,
    estimatedMinutes: Number(row.estimatedMinutes),
    vehicleType: row.vehicleType,
    maxPassengers: Number(row.maxPassengers),
    href: `/taxi?${new URLSearchParams({ route: row.slug || String(row.id) })}`,
  }));
}

const PlannerInventory = {
  /**
   * What Tripzo can book for a trip, straight from the database: hotels at the destination, bus and flight
   * routes both ways, and taxi transfers. Empty lists are normal while inventory is still being added.
   */
  async forTrip({ origin, destination, startDate, days, travelers }) {
    const [from, to] = await Promise.all([resolvePlace(origin), resolvePlace(destination)]);
    const endDate = startDate && days ? addDays(startDate, days - 1) : null;
    const nights = Math.max(1, (days || 1) - 1);
    const guests = travelers || 1;

    const [hotels, outboundBuses, returnBuses, outboundFlight, returnFlight, taxis] = await Promise.all([
      hotelsIn(to.cities, { checkIn: startDate, checkOut: startDate ? addDays(startDate, nights) : null, guests }),
      busRoutes(from.cities, to.cities, { date: startDate, passengers: guests }),
      busRoutes(to.cities, from.cities, { date: endDate, passengers: guests }),
      flightRoute(from.airportCode, to.airportCode, { date: startDate, travelers: guests }),
      flightRoute(to.airportCode, from.airportCode, { date: endDate, travelers: guests }),
      taxiRoutes(from.name, to.cities),
    ]);

    return {
      destination: to.destination,
      hotels,
      buses: [...outboundBuses, ...returnBuses],
      flights: [outboundFlight, returnFlight].filter(Boolean),
      taxis,
    };
  },

  /** Hotels a saved plan points to, so the plan can show what Tripzo currently lists for them. */
  async hotelsByIds(ids) {
    const wanted = [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))];
    if (!wanted.length) return [];
    const [rows] = await pool.query(
      "SELECT id, slug, name, city FROM hotels WHERE status = 'active' AND id IN (?)",
      [wanted],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      city: row.city,
      href: `/stays/${encodeURIComponent(row.slug || row.id)}`,
    }));
  },
};

/** The inventory as the AI sees it: no links or images, just what it needs to choose and price. */
export function inventoryForPrompt(inventory) {
  return {
    hotels: inventory.hotels.map(({ id, name, city, starRating, propertyType, pricePerNight, currency, availableForDates }) => ({
      id, name, city, starRating, propertyType, pricePerNight, currency, availableForDates,
    })),
    busRoutes: inventory.buses.map(({ ref, fromCity, toCity, upcomingDepartures, departuresOnTravelDate, fromFare, currency, typicalMinutes }) => ({
      ref, fromCity, toCity, upcomingDepartures, departuresOnTravelDate, fromFarePerSeat: fromFare, currency, typicalMinutes,
    })),
    flightRoutes: inventory.flights.map(({ ref, fromCity, toCity, schedules, lowestPublishedFare, currency, flightsOnTravelDate }) => ({
      ref, fromCity, toCity, schedules, lowestFarePerPerson: lowestPublishedFare, currency, flightsOnTravelDate,
    })),
    taxiRoutes: inventory.taxis.map(({ ref, pickupLocation, destination, fare, currency, estimatedMinutes, vehicleType, maxPassengers }) => ({
      ref, pickupLocation, destination, farePerVehicle: fare, currency, estimatedMinutes, vehicleType, maxPassengers,
    })),
  };
}

export default PlannerInventory;
