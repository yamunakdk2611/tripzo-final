// Hotel and taxi booking checks against TEST rows (a TEST hotel with one room type, a TEST taxi route, stays-test-* users).
// Deletes only what it created.
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';

const BASE = 'http://localhost:3100';
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: +process.env.DB_PORT || 3306, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, dateStrings: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`); };
async function call(method, path, { body, cookie } = {}) {
  const res = await fetch(`${BASE}/api/${path}`, { method, headers: { 'x-forwarded-for': `test-${randomUUID()}`, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => null), setCookie: res.headers.get('set-cookie') };
}
const nepalDate = (o) => new Date(Date.now() + (5 * 60 + 45) * 60000 + o * 86400000).toISOString().slice(0, 10);
const stamp = Date.now();
const emails = [`stays-test-a-${stamp}@example.com`, `stays-test-b-${stamp}@example.com`];
const ids = {};
const refs = { hotel: [], taxi: [] };

try {
  const slug = `test-stays-lodge-${stamp}`;
  let [x] = await db.query("INSERT INTO hotels (name, slug, address, city, country, country_code, status, star_rating, payment_policy) VALUES ('TEST Stays Lodge (auto-deleted)', ?, 'TEST Road', 'TESTCITY Stays', 'Nepal', 'NP', 'active', 3, 'pay_at_hotel')", [slug]);
  ids.hotel = x.insertId;
  [x] = await db.query("INSERT INTO hotel_rooms (hotel_id, room_name, room_type, capacity, price_per_night, currency, total_rooms, available_rooms, status) VALUES (?, 'TEST Twin', 'twin', 2, 2500, 'NPR', 2, 2, 'active')", [ids.hotel]);
  ids.room = x.insertId;
  const taxiSlug = `test-stays-taxi-${stamp}`;
  [x] = await db.query("INSERT INTO taxi_routes (slug, pickup_location, destination, fare, currency, estimated_minutes, vehicle_type, max_passengers, status) VALUES (?, 'TESTCITY Stays Airport', 'TESTCITY Stays Centre', 900, 'NPR', 25, 'TEST Sedan', 4, 'active')", [taxiSlug]);
  ids.taxi = x.insertId;

  const cookies = [];
  for (const email of emails) {
    const r = await call('POST', 'customer/register', { body: { fullName: 'TEST Stays', email, password: 'test-password-123456' } });
    cookies.push((r.setCookie || '').split(';')[0]);
  }
  const [A, B] = cookies;
  check('two TEST customers registered', cookies.every((c) => c.startsWith('tripzo_customer=')));

  // ---------- Hotels: search and details ----------
  const checkIn = nepalDate(10);
  const checkOut = nepalDate(12);
  let r = await call('GET', `hotels?city=${encodeURIComponent('TESTCITY Stays')}&checkIn=${checkIn}&checkOut=${checkOut}&guests=2`);
  check('hotel search by city returns the TEST hotel with its price', r.status === 200 && JSON.stringify(r.json).includes('TEST Stays Lodge'), `${r.status}`);
  r = await call('GET', 'hotels/cities');
  check('hotel cities include the TEST city', r.status === 200 && JSON.stringify(r.json).includes('TESTCITY Stays'));
  r = await call('GET', `hotels/${slug}`);
  const byId = r.status === 200 ? r : await call('GET', `hotels/${ids.hotel}`);
  check('hotel details load', byId.status === 200 && JSON.stringify(byId.json).includes('TEST Stays Lodge'), `${byId.status}`);
  r = await call('GET', `hotels/${ids.hotel}/availability?checkIn=${checkIn}&checkOut=${checkOut}`);
  check('availability: 2 of 2 rooms free', r.status === 200 && /"available(Rooms)?":2/.test(JSON.stringify(r.json)), JSON.stringify(r.json).slice(0, 300));

  // ---------- Hotels: validation ----------
  const stay = (extra = {}) => ({ hotelId: ids.hotel, roomId: ids.room, guestName: 'TEST Guest', guestEmail: 'stays-guest@example.com', guestPhone: '9800000000', checkIn, checkOut, adults: 2, children: 0, rooms: 1, paymentOption: 'pay_at_hotel', ...extra });
  const bad = async (name, body, status = 400) => { const res = await call('POST', 'hotels/reservations', { body, cookie: A }); check(`hotel validation: ${name} → ${status}`, res.status === status, `${res.status} ${res.json?.message}`); };
  await bad('check-out before check-in', stay({ checkOut: checkIn }));
  await bad('check-in in the past', stay({ checkIn: '2020-01-01', checkOut: '2020-01-03' }));
  await bad('invalid email', stay({ guestEmail: 'nope' }));
  await bad('invalid phone', stay({ guestPhone: 'abc' }));
  await bad('5 guests in one twin room', stay({ adults: 5 }));
  await bad('payment option the hotel does not allow', stay({ paymentOption: 'deposit' }));
  await bad('room from another hotel', stay({ hotelId: ids.hotel + 100000 }), 404);

  // ---------- Hotels: reserve, history, overbooking, cancel ----------
  r = await call('POST', 'hotels/reservations', { body: stay({ guestName: 'TEST Guest नेपाली' }), cookie: A });
  const hotelRef = r.json?.data?.bookingReference;
  if (hotelRef) refs.hotel.push(hotelRef);
  check('reservation (pay at hotel) → 201, confirmed, HTL reference, 2 nights priced', r.status === 201 && /^HTL-[A-F0-9]{24}$/.test(hotelRef || '') && r.json.data.status === 'CONFIRMED' && Number(r.json.data.nights) === 2, `${r.status} ${r.json?.message}`);
  check('Nepali guest name stored and returned intact', r.json?.data?.guestName === 'TEST Guest नेपाली');
  r = await call('POST', 'hotels/reservations', { body: stay({ rooms: 1 }) });
  if (r.json?.data?.bookingReference) refs.hotel.push(r.json.data.bookingReference);
  check('guest (no account) can reserve the second room', r.status === 201);
  r = await call('POST', 'hotels/reservations', { body: stay(), cookie: A });
  if (r.json?.data?.bookingReference) refs.hotel.push(r.json.data.bookingReference);
  check('third reservation for 2 rooms → 409, no overbooking', r.status === 409, `${r.status} ${r.json?.message}`);
  r = await call('GET', `hotels/${ids.hotel}/availability?checkIn=${checkIn}&checkOut=${checkOut}`);
  check('sold out: the room is no longer offered for those dates', r.status === 200 && !JSON.stringify(r.json).includes('TEST Twin'), JSON.stringify(r.json).slice(0, 300));
  r = await call('GET', `hotels/reservations/${hotelRef}`);
  check('reservation lookup by reference', r.status === 200 && r.json.data.bookingReference === hotelRef);
  check('malformed reference → 404', (await call('GET', 'hotels/reservations/HTL-123')).status === 404);
  r = await call('GET', 'customer/bookings', { cookie: A });
  check('booking history (customer A) lists the hotel reservation', r.status === 200 && JSON.stringify(r.json).includes(hotelRef));
  r = await call('GET', 'customer/bookings', { cookie: B });
  check('booking history (customer B) does not', r.status === 200 && !JSON.stringify(r.json).includes(hotelRef));
  check('booking history signed out → 401', (await call('GET', 'customer/bookings')).status === 401);
  r = await call('PUT', `hotels/reservations/${hotelRef}/cancel`);
  check('cancel → 200, status CANCELLED', r.status === 200 && r.json.data.status === 'CANCELLED', `${r.status} ${r.json?.message}`);
  check('cancel again → 409', (await call('PUT', `hotels/reservations/${hotelRef}/cancel`)).status === 409);
  r = await call('GET', `hotels/${ids.hotel}/availability?checkIn=${checkIn}&checkOut=${checkOut}`);
  check('cancelled room is offered again (1 free)', /"available(Rooms)?":1/.test(JSON.stringify(r.json)), JSON.stringify(r.json).slice(0, 300));

  // Online payment policy: full payment starts an eSewa sandbox form, reservation stays pending until paid.
  await db.query("UPDATE hotels SET payment_policy = 'full' WHERE id = ?", [ids.hotel]);
  r = await call('POST', 'hotels/reservations', { body: stay({ paymentOption: 'full', checkIn: nepalDate(20), checkOut: nepalDate(21) }), cookie: A });
  const paidRef = r.json?.data?.bookingReference;
  if (paidRef) refs.hotel.push(paidRef);
  check('full-payment reservation → PENDING with the whole amount due now', r.status === 201 && r.json.data.status === 'PENDING' && Number(r.json.data.amountDueNow) === Number(r.json.data.totalAmount), `${r.status} ${JSON.stringify(r.json?.data || r.json).slice(0, 200)}`);
  r = await call('POST', `payments/hotel/${paidRef}/start`, { body: { provider: 'esewa' }, cookie: A });
  check('payment start (eSewa sandbox) → signed form, no money moved', r.status === 201 && r.json.data.method === 'form' && r.json.data.provider === 'esewa', `${r.status} ${r.json?.message}`);
  r = await call('POST', `payments/hotel/${paidRef}/demo`, { cookie: A });
  check('demo payment refused while a real sandbox gateway is configured (NPR)', r.status === 409);
  r = await call('POST', `payments/hotel/${paidRef}/verify`, { body: { provider: 'esewa', data: 'bm90LXJlYWw=' }, cookie: A });
  check('payment verify with a forged eSewa response is rejected', r.status >= 400 && r.status < 500, `${r.status} ${r.json?.message}`);
  r = await call('GET', `hotels/reservations/${paidRef}`);
  check('…and the reservation is still unpaid', r.json?.data?.paymentStatus !== 'PAID' && r.json?.data?.status === 'PENDING');

  // ---------- Taxis ----------
  r = await call('GET', 'taxis/routes');
  check('taxi routes include the TEST route', r.status === 200 && JSON.stringify(r.json).includes('TESTCITY Stays Airport'));
  r = await call('GET', `taxis/routes/${taxiSlug}`);
  check('taxi route by slug', r.status === 200 && r.json.data.id === ids.taxi);
  check('unknown taxi slug → 404', (await call('GET', 'taxis/routes/no-such-route-test')).status === 404);
  const ride = (extra = {}) => ({ routeId: ids.taxi, passengers: 2, customerName: 'TEST Rider', customerPhone: '9800000001', customerEmail: emails[0], pickupDate: nepalDate(5), pickupTime: '09:30', paymentMethod: 'cash', ...extra });
  const badRide = async (name, body, status = 400) => { const res = await call('POST', 'taxis/bookings', { body, cookie: A }); check(`taxi validation: ${name} → ${status}`, res.status === status, `${res.status} ${res.json?.message}`); };
  await badRide('pickup in the past', ride({ pickupDate: '2020-01-01' }));
  await badRide('5 passengers in a 4-seat car', ride({ passengers: 5 }));
  await badRide('invalid phone', ride({ customerPhone: 'x' }));
  await badRide('unknown payment method', ride({ paymentMethod: 'bitcoin' }));
  await badRide('inactive or unknown route', ride({ routeId: ids.taxi + 100000 }), 404);
  r = await call('POST', 'taxis/bookings', { body: ride(), cookie: A });
  const taxiRef = r.json?.data?.bookingReference;
  if (taxiRef) refs.taxi.push(taxiRef);
  check('taxi booking (cash) → 201 with a TAX reference and the route fare', r.status === 201 && /^TAX-[A-F0-9]{24}$/.test(taxiRef || '') && Number(r.json.data.totalAmount) >= 900, `${r.status} ${r.json?.message}`);
  r = await call('GET', `taxis/bookings/${taxiRef}`);
  check('taxi booking lookup', r.status === 200 && r.json.data.bookingReference === taxiRef);
  r = await call('GET', 'customer/bookings', { cookie: A });
  check('booking history lists the taxi ride', JSON.stringify(r.json).includes(taxiRef));
  r = await call('PUT', `taxis/bookings/${taxiRef}/cancel`);
  check('taxi cancel → CANCELLED, second cancel → 409', r.status === 200 && r.json.data.status === 'CANCELLED' && (await call('PUT', `taxis/bookings/${taxiRef}/cancel`)).status === 409);

  // ---------- Pages ----------
  for (const path of [`/stays/${slug}`, `/stays/booking/${hotelRef}`, `/taxi/booking/${taxiRef}`, '/stays?city=TESTCITY%20Stays', '/taxi']) {
    const page = await fetch(`${BASE}${path}`);
    check(`page ${path.replace(/[A-F0-9]{24}/, '…')} → 200`, page.status === 200, String(page.status));
  }
} catch (error) {
  check('script error', false, error.stack);
} finally {
  if (ids.hotel) await db.query("DELETE FROM service_payments WHERE booking_type = 'hotel' AND booking_id IN (SELECT id FROM hotel_reservations WHERE hotel_id = ?)", [ids.hotel]);
  if (ids.taxi) await db.query("DELETE FROM service_payments WHERE booking_type = 'taxi' AND booking_id IN (SELECT id FROM taxi_bookings WHERE route_id = ?)", [ids.taxi]);
  if (ids.hotel) await db.query('DELETE FROM hotel_reservations WHERE hotel_id = ?', [ids.hotel]);
  if (ids.taxi) await db.query('DELETE FROM taxi_bookings WHERE route_id = ?', [ids.taxi]);
  await db.query('DELETE FROM users WHERE email IN (?)', [emails]);
  if (ids.room) await db.query('DELETE FROM hotel_rooms WHERE id = ?', [ids.room]);
  if (ids.hotel) await db.query('DELETE FROM hotels WHERE id = ?', [ids.hotel]);
  if (ids.taxi) await db.query('DELETE FROM taxi_routes WHERE id = ?', [ids.taxi]);
  const [[left]] = await db.query("SELECT (SELECT COUNT(*) FROM hotels WHERE name LIKE 'TEST Stays%')+(SELECT COUNT(*) FROM taxi_routes WHERE pickup_location LIKE 'TESTCITY Stays%')+(SELECT COUNT(*) FROM users WHERE email LIKE 'stays-test-%')+(SELECT COUNT(*) FROM hotel_reservations WHERE guest_name LIKE 'TEST Guest%')+(SELECT COUNT(*) FROM taxi_bookings WHERE customer_name = 'TEST Rider') n");
  console.log(`\n${results.filter((x) => x.ok).length}/${results.length} passed · test rows left after cleanup: ${left.n}`);
  await db.end();
}
