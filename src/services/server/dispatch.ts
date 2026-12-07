import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';

import dbPool from '@/services/server/db';
import * as admin from '@/services/server/controllers/adminController.js';
import * as airports from '@/services/server/controllers/airportController.js';
import * as bookings from '@/services/server/controllers/bookingController.js';
import * as customers from '@/services/server/controllers/customerController.js';
import * as flights from '@/services/server/controllers/flightController.js';
import * as travel from '@/services/server/controllers/travelController.js';
import requireAdmin from '@/services/server/Middleware/requireAdmin.js';
import { optionalCustomer, requireCustomer } from '@/services/server/Middleware/requireCustomer.js';
import HttpError from '@/services/server/utils/HttpError.js';
import { ADMIN_COOKIE, CUSTOMER_COOKIE, sessionCookieOptions } from '@/lib/server/session';

type Controller = (
  request: ApiRequest,
  response: ApiResponse,
  next: (error?: unknown) => void,
) => unknown;

interface ApiRequest {
  body: unknown;
  params: Record<string, string>;
  query: Record<string, string>;
  method: string;
  path: string;
  ip: string;
  admin?: Record<string, unknown>;
  customer?: Record<string, unknown>;
  get(name: string): string | undefined;
}

interface ApiResponse {
  statusCode: number;
  payload: unknown;
  headersSent: boolean;
  status(code: number): ApiResponse;
  json(payload: unknown): ApiResponse;
}

interface ApiRoute {
  method: string;
  path: string;
  handler: Controller;
  middleware: Controller[];
}

const publicRoute = (method: string, path: string, handler: Controller): ApiRoute => ({
  method,
  path,
  handler,
  middleware: [],
});

const customerRoute = (
  method: string,
  path: string,
  handler: Controller,
  middleware: Controller = requireCustomer,
): ApiRoute => ({ method, path, handler, middleware: [middleware] });

const adminRoute = (method: string, path: string, handler: Controller): ApiRoute => ({
  method,
  path,
  handler,
  middleware: [requireAdmin],
});

const routes: ApiRoute[] = [
  publicRoute('GET', '/airports', airports.getAirports),
  publicRoute('GET', '/airports/:code', airports.getAirportByCode),
  publicRoute('GET', '/flights/search', flights.searchFlights),
  publicRoute('POST', '/bookings', bookings.createBooking),
  publicRoute('GET', '/bookings/:reference', bookings.getBooking),
  publicRoute('POST', '/bookings/:reference/demo-payment', bookings.simulateDemoPayment),
  publicRoute('POST', '/customer/register', customers.registerCustomer),
  publicRoute('POST', '/customer/login', customers.loginCustomer),
  customerRoute('GET', '/customer/me', customers.customerProfile),
  customerRoute('GET', '/customer/bookings', customers.customerTravelBookings),
  publicRoute('GET', '/hotels', travel.getHotels),
  publicRoute('GET', '/hotels/:hotelId', travel.getHotelById),
  publicRoute('GET', '/hotels/:hotelId/rooms', travel.getHotelRooms),
  publicRoute('GET', '/hotels/:hotelId/availability', travel.getHotelAvailability),
  customerRoute('POST', '/hotels/reservations', travel.createHotelReservation, optionalCustomer),
  publicRoute('GET', '/hotels/reservations/:reference', travel.getHotelReservation),
  publicRoute('PUT', '/hotels/reservations/:reference/cancel', travel.cancelHotelReservation),
  publicRoute('GET', '/taxis/routes', travel.getTaxiRoutes),
  publicRoute('GET', '/taxis/routes/:slug', travel.getTaxiRouteBySlug),
  customerRoute('POST', '/taxis/bookings', travel.createTaxiBooking, optionalCustomer),
  publicRoute('GET', '/taxis/bookings/:reference', travel.getTaxiBooking),
  publicRoute('PUT', '/taxis/bookings/:reference/cancel', travel.cancelTaxiBooking),
  publicRoute('POST', '/admin/login', admin.login),
  adminRoute('GET', '/admin/dashboard', admin.fullDashboard),
  adminRoute('GET', '/admin/flights', admin.listFlights),
  adminRoute('GET', '/admin/flights/:id', admin.getFlight),
  adminRoute('POST', '/admin/flights', admin.saveFlight),
  adminRoute('PUT', '/admin/flights/:id', admin.saveFlight),
  adminRoute('DELETE', '/admin/flights/:id', admin.deleteFlight),
  adminRoute('GET', '/admin/airlines', admin.airlines),
  adminRoute('GET', '/admin/airlines/:id', admin.airline),
  adminRoute('POST', '/admin/airlines', admin.saveAirline),
  adminRoute('PUT', '/admin/airlines/:id', admin.saveAirline),
  adminRoute('DELETE', '/admin/airlines/:id', admin.deleteAirline),
  adminRoute('GET', '/admin/airports', admin.airports),
  adminRoute('GET', '/admin/airports/:id', admin.airport),
  adminRoute('POST', '/admin/airports', admin.saveAirport),
  adminRoute('PUT', '/admin/airports/:id', admin.saveAirport),
  adminRoute('DELETE', '/admin/airports/:id', admin.deleteAirport),
  adminRoute('GET', '/admin/hotels', admin.hotels),
  adminRoute('GET', '/admin/hotels/:id', admin.hotel),
  adminRoute('POST', '/admin/hotels', admin.saveHotel),
  adminRoute('PUT', '/admin/hotels/:id', admin.saveHotel),
  adminRoute('DELETE', '/admin/hotels/:id', admin.deleteHotel),
  adminRoute('GET', '/admin/hotels/:hotelId/rooms', admin.rooms),
  adminRoute('GET', '/admin/hotels/:hotelId/content', admin.adminHotelContent),
  adminRoute('PUT', '/admin/hotels/:hotelId/content', admin.saveAdminHotelContent),
  adminRoute('POST', '/admin/hotels/:hotelId/rooms', admin.saveRoom),
  adminRoute('PUT', '/admin/hotels/:hotelId/rooms/:roomId', admin.saveRoom),
  adminRoute('DELETE', '/admin/hotels/:hotelId/rooms/:roomId', admin.deleteRoom),
  adminRoute('GET', '/admin/hotel-reservations', admin.adminHotelReservations),
  adminRoute('GET', '/admin/taxi/routes', admin.adminTaxiRoutes),
  adminRoute('POST', '/admin/taxi/routes', admin.createAdminTaxiRoute),
  adminRoute('PUT', '/admin/taxi/routes/:id', admin.updateAdminTaxiRoute),
  adminRoute('DELETE', '/admin/taxi/routes/:id', admin.deleteAdminTaxiRoute),
  adminRoute('GET', '/admin/taxi/bookings', admin.adminTaxiBookings),
  adminRoute('PUT', '/admin/taxi/bookings/:id', admin.updateAdminTaxiBooking),
  adminRoute('GET', '/admin/bookings', admin.bookings),
  adminRoute('GET', '/admin/bookings/:id', admin.booking),
  adminRoute('PUT', '/admin/bookings/:id/status', admin.changeBookingStatus),
  adminRoute('POST', '/admin/bookings/:id/cancel', admin.cancelBooking),
  adminRoute('GET', '/admin/users', admin.users),
  adminRoute('GET', '/admin/users/:id', admin.user),
  adminRoute('PUT', '/admin/users/:id', admin.updateUser),
  adminRoute('PUT', '/admin/users/:id/status', admin.updateUserStatus),
  adminRoute('PUT', '/admin/users/:id/role', admin.updateUserRole),
  adminRoute('GET', '/admin/payments', admin.payments),
  adminRoute('GET', '/admin/fares', admin.fares),
  adminRoute('POST', '/admin/fares', admin.createFare),
  adminRoute('PUT', '/admin/fares/:id', admin.updateFare),
  adminRoute('DELETE', '/admin/fares/:id', admin.deleteFare),
  adminRoute('GET', '/admin/audit-logs', admin.auditLogs),
  adminRoute('GET', '/admin/settings/profile', admin.profile),
  adminRoute('PUT', '/admin/settings/profile', admin.updateProfile),
  adminRoute('PUT', '/admin/settings/password', admin.changePassword),
  adminRoute('POST', '/admin/logout', admin.logout),
];

const SESSION_STARTERS: Record<string, string> = {
  'admin/login': ADMIN_COOKIE,
  'customer/login': CUSTOMER_COOKIE,
  'customer/register': CUSTOMER_COOKIE,
};

function isCrossSiteWrite(request: NextRequest) {
  if (request.method === 'GET') return false;
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

function matchRoute(method: string, path: string) {
  const actual = path.split('/').filter(Boolean);

  for (const route of routes) {
    if (route.method !== method) continue;
    const expected = route.path.split('/').filter(Boolean);
    if (expected.length !== actual.length) continue;

    const params: Record<string, string> = {};
    let matches = true;
    expected.forEach((segment, index) => {
      if (segment.startsWith(':')) params[segment.slice(1)] = actual[index];
      else if (segment !== actual[index]) matches = false;
    });

    if (matches) return { route, params };
  }

  return null;
}

function makeResponse(): ApiResponse {
  return {
    statusCode: 200,
    payload: undefined,
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      this.headersSent = true;
      return this;
    },
  };
}

async function invoke(handler: Controller, request: ApiRequest, response: ApiResponse) {
  let nextError: unknown;
  await handler(request, response, (error) => {
    if (error) nextError = error;
  });
  if (nextError) throw nextError;
}

function errorResponse(error: unknown, method: string, path: string) {
  const value = typeof error === 'object' && error !== null ? error : {};
  const code = 'code' in value ? String(value.code) : 'Error';
  const customStatus =
    'status' in value && typeof value.status === 'number'
      ? value.status
      : 'statusCode' in value && typeof value.statusCode === 'number'
        ? value.statusCode
        : 500;
  const status = code === 'ER_ACCESS_DENIED_ERROR' ? 503 : customStatus;
  const message =
    code === 'ER_ACCESS_DENIED_ERROR'
      ? 'Next.js cannot authenticate with MySQL. Check DB_USER and DB_PASSWORD in .env.local.'
      : status >= 400 && status < 500
        ? error instanceof Error
          ? error.message
          : 'The request could not be completed.'
        : status === 503 || status === 504
          ? error instanceof Error
            ? error.message
            : 'A required service is unavailable.'
          : 'Tripzo could not complete the request. Please try again.';

  console.error('Tripzo API request failed', { method, path, code, status });
  return NextResponse.json({ success: false, message }, { status });
}

function clearCookie(response: NextResponse, name: string) {
  response.cookies.set(name, '', { ...sessionCookieOptions(0), sameSite: 'lax' });
}

async function readJsonBody(request: NextRequest) {
  if (request.method === 'GET' || request.method === 'HEAD') return {};
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) return {};

  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > 50 * 1024) throw new HttpError(413, 'Request body is too large.');

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > 50 * 1024) {
    throw new HttpError(413, 'Request body is too large.');
  }
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Request body must contain valid JSON.');
  }
}

export async function handleApiRequest(request: NextRequest) {
  const rawPath = request.nextUrl.pathname.replace(/^\/api\/?/, '');
  const segments = rawPath.split('/').filter(Boolean);
  let path: string;
  try {
    const decoded = segments.map((segment) => decodeURIComponent(segment));
    if (
      decoded.some(
        (segment) =>
          segment === '.' ||
          segment === '..' ||
          segment.includes('/') ||
          segment.includes('\\'),
      )
    ) {
      return NextResponse.json(
        { success: false, message: 'Invalid API path.' },
        { status: 400 },
      );
    }
    path = `/${decoded.join('/')}`;
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid API path.' },
      { status: 400 },
    );
  }

  if (isCrossSiteWrite(request)) {
    return NextResponse.json(
      { success: false, message: 'Cross-site requests are not allowed.' },
      { status: 403 },
    );
  }

  if (path === '/customer/logout' && request.method === 'POST') {
    const response = NextResponse.json({ success: true, data: { loggedOut: true } });
    clearCookie(response, CUSTOMER_COOKIE);
    return response;
  }

  if (path === '/health' && request.method === 'GET') {
    try {
      await dbPool.query('SELECT 1');
      return NextResponse.json({ success: true, data: { status: 'ok' } });
    } catch (error) {
      return errorResponse(error, request.method, path);
    }
  }

  const match = matchRoute(request.method, path);
  if (!match) {
    return NextResponse.json(
      { success: false, message: 'API endpoint not found.' },
      { status: 404 },
    );
  }

  const { route, params } = match;
  const sessionCookie = path.startsWith('/admin/') ? ADMIN_COOKIE : CUSTOMER_COOKIE;
  const token = request.cookies.get(sessionCookie)?.value;
  const headers = new Headers();
  for (const name of ['content-type', 'idempotency-key', 'x-forwarded-for', 'user-agent']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (token) headers.set('authorization', `Bearer ${token}`);

  const forwardFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const syntheticRequest: ApiRequest = {
    body: {},
    params,
    query: Object.fromEntries(request.nextUrl.searchParams.entries()),
    method: request.method,
    path: `/api${path}`,
    ip: forwardFor || 'unknown',
    get: (name) => headers.get(name) || undefined,
  };
  const syntheticResponse = makeResponse();

  try {
    syntheticRequest.body = await readJsonBody(request);
    for (const middleware of route.middleware) {
      await invoke(middleware, syntheticRequest, syntheticResponse);
      if (syntheticResponse.headersSent) break;
    }
    if (!syntheticResponse.headersSent) {
      await invoke(route.handler, syntheticRequest, syntheticResponse);
    }
    if (!syntheticResponse.headersSent) {
      throw new Error('API handler completed without a response.');
    }

    const starter = SESSION_STARTERS[path.replace(/^\//, '')];
    const payload = syntheticResponse.payload;
    if (
      starter &&
      syntheticResponse.statusCode >= 200 &&
      syntheticResponse.statusCode < 300 &&
      typeof payload === 'object' &&
      payload !== null &&
      'token' in payload &&
      typeof payload.token === 'string'
    ) {
      const { token: sessionToken, ...safePayload } = payload;
      const response = NextResponse.json(safePayload, { status: syntheticResponse.statusCode });
      response.cookies.set(starter, sessionToken, sessionCookieOptions());
      return response;
    }

    const response = NextResponse.json(syntheticResponse.payload, {
      status: syntheticResponse.statusCode,
    });
    if (
      path === '/admin/logout' ||
      (syntheticResponse.statusCode === 401 && token)
    ) {
      clearCookie(response, sessionCookie);
    }
    return response;
  } catch (error) {
    const response = errorResponse(error, request.method, `/api${path}`);
    if (path === '/admin/logout') clearCookie(response, ADMIN_COOKIE);
    else if (response.status === 401 && token) clearCookie(response, sessionCookie);
    return response;
  }
}
