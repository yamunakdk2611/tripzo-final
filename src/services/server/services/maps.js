import HttpError from "../utils/HttpError.js";

/*
 * Address search, reverse geocoding and driving routes, always called from the server so the browser never
 * talks to the map services directly and prices are never based on a distance the browser sent.
 *
 * Defaults (no API key needed):
 *   GEOCODER_URL  https://nominatim.openstreetmap.org   (OpenStreetMap Nominatim, max 1 request/second)
 *   ROUTING_URL   https://router.project-osrm.org       (OSRM public demo server, light use only)
 * Both public servers are meant for light use. For production traffic point these variables at your own
 * Nominatim/OSRM instances or a compatible commercial host. MAPS_USER_AGENT identifies the app to them.
 *
 * When a service fails the API says so (503). It never falls back to a straight-line or invented distance.
 */

const GEOCODER_URL = (process.env.GEOCODER_URL || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
const ROUTING_URL = (process.env.ROUTING_URL || "https://router.project-osrm.org").replace(/\/+$/, "");
const USER_AGENT = process.env.MAPS_USER_AGENT || "travel-booking-platform/1.0 (self-hosted)";
const TIMEOUT_MS = 8000;

/** Taxi service area: Nepal's bounding box. */
export const SERVICE_AREA = { south: 26.3, north: 30.5, west: 80.0, east: 88.3 };

export function insideServiceArea({ lat, lng }) {
  return lat >= SERVICE_AREA.south && lat <= SERVICE_AREA.north && lng >= SERVICE_AREA.west && lng <= SERVICE_AREA.east;
}

/** Great-circle distance in km. Used only to rank nearby drivers, never to price a ride. */
export function haversineKm(a, b) {
  const rad = (value) => (value * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function createCache(limit, ttlMs) {
  const entries = new Map();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (Date.now() - entry.at > ttlMs) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      if (entries.size >= limit) entries.delete(entries.keys().next().value);
      entries.set(key, { at: Date.now(), value });
    },
  };
}

const searchCache = createCache(500, 24 * 60 * 60 * 1000);
const reverseCache = createCache(1000, 24 * 60 * 60 * 1000);
const routeCache = createCache(1000, 60 * 60 * 1000);

// Nominatim's policy allows one request per second; requests from this process queue behind each other.
let geocoderQueue = Promise.resolve();
let lastGeocoderCall = 0;
function throttledGeocoder(task) {
  const run = geocoderQueue.then(async () => {
    const wait = lastGeocoderCall + 1100 - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastGeocoderCall = Date.now();
    return task();
  });
  geocoderQueue = run.catch(() => {});
  return run;
}

async function getJson(url, unavailableMessage) {
  let response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", "Accept-Language": "en" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    console.error("Map service request failed", { host: new URL(url).host, code: error?.name || "Error" });
    throw new HttpError(503, unavailableMessage);
  }
  if (response.status === 429) throw new HttpError(503, `${unavailableMessage} (the map service is busy).`);
  const body = await response.json().catch(() => null);
  if (!response.ok && !body) {
    console.error("Map service returned an error", { host: new URL(url).host, status: response.status });
    throw new HttpError(503, unavailableMessage);
  }
  return body;
}

const round = (value, places = 5) => Number(Number(value).toFixed(places));

function placeLabel(item) {
  const address = item.address || {};
  const primary = item.name || address.road || address.neighbourhood || address.suburb || "";
  const area = address.suburb || address.neighbourhood || address.village || address.town || address.city_district || "";
  const city = address.city || address.town || address.municipality || address.village || address.county || "";
  const parts = [primary, area, city].filter((part, index, all) => part && all.indexOf(part) === index);
  return (parts.length ? parts.join(", ") : String(item.display_name || "")).slice(0, 255);
}

export async function searchPlaces(query) {
  const text = String(query || "").trim().replace(/\s+/g, " ");
  if (text.length < 3) throw new HttpError(400, "Type at least 3 characters to search for a place.");
  if (text.length > 120) throw new HttpError(400, "Keep the search under 120 characters.");
  const key = text.toLowerCase();
  const cached = searchCache.get(key);
  if (cached) return cached;

  const params = new URLSearchParams({
    q: text,
    format: "jsonv2",
    addressdetails: "1",
    limit: "6",
    countrycodes: "np",
    viewbox: `${SERVICE_AREA.west},${SERVICE_AREA.north},${SERVICE_AREA.east},${SERVICE_AREA.south}`,
    bounded: "1",
  });
  const body = await throttledGeocoder(() => getJson(`${GEOCODER_URL}/search?${params}`, "Address search is unavailable right now"));
  const results = (Array.isArray(body) ? body : [])
    .map((item) => ({
      label: placeLabel(item),
      fullAddress: String(item.display_name || "").slice(0, 400),
      lat: round(item.lat),
      lng: round(item.lon),
    }))
    .filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lng) && insideServiceArea(place));
  searchCache.set(key, results);
  return results;
}

export async function reversePlace(lat, lng) {
  const point = { lat: round(lat), lng: round(lng) };
  if (!insideServiceArea(point)) throw new HttpError(422, "Tripzo taxis operate in Nepal only. Choose a place in Nepal.");
  const key = `${round(lat, 4)},${round(lng, 4)}`;
  const cached = reverseCache.get(key);
  if (cached) return cached;

  const params = new URLSearchParams({ lat: String(point.lat), lon: String(point.lng), format: "jsonv2", addressdetails: "1", zoom: "18" });
  const body = await throttledGeocoder(() => getJson(`${GEOCODER_URL}/reverse?${params}`, "Address lookup is unavailable right now"));
  const result = body && !body.error
    ? { label: placeLabel(body), fullAddress: String(body.display_name || "").slice(0, 400), ...point }
    : { label: `Pinned location (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`, fullAddress: null, ...point };
  reverseCache.set(key, result);
  return result;
}

/** Driving distance, time and line between two points, from the routing service. */
export async function drivingRoute(from, to) {
  const a = { lat: round(from.lat), lng: round(from.lng) };
  const b = { lat: round(to.lat), lng: round(to.lng) };
  const key = `${a.lat},${a.lng};${b.lat},${b.lng}`;
  const cached = routeCache.get(key);
  if (cached) return cached;

  const url = `${ROUTING_URL}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=simplified&geometries=polyline&alternatives=false&steps=false`;
  const body = await getJson(url, "Route calculation is unavailable right now");
  if (body?.code === "NoRoute" || body?.code === "NoSegment") {
    throw new HttpError(422, "No driving route was found between these places. Move the pins closer to a road.");
  }
  const route = body?.routes?.[0];
  if (body?.code !== "Ok" || !route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) {
    console.error("Routing service gave no usable route", { code: body?.code || "none" });
    throw new HttpError(503, "Route calculation is unavailable right now");
  }
  const result = {
    distanceKm: Math.round(route.distance / 10) / 100,
    minutes: Math.max(1, Math.round(route.duration / 60)),
    polyline: typeof route.geometry === "string" ? route.geometry : null,
    source: "osrm",
  };
  routeCache.set(key, result);
  return result;
}
