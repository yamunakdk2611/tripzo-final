import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';

import dbPool from '@/services/server/db';
import * as admin from '@/services/server/controllers/adminController.js';
import * as airports from '@/services/server/controllers/airportController.js';
import * as adminPlatform from '@/services/server/controllers/adminPlatformController.js';
import * as bookings from '@/services/server/controllers/bookingController.js';
import * as buses from '@/services/server/controllers/busController.js';
import * as banners from '@/services/server/controllers/bannerController.js';
import * as checkout from '@/services/server/controllers/checkoutController.js';
import * as content from '@/services/server/controllers/contentController.js';
import * as customers from '@/services/server/controllers/customerController.js';
import * as flights from '@/services/server/controllers/flightController.js';
import * as ops from '@/services/server/controllers/operationsController.js';
import * as planner from '@/services/server/controllers/plannerController.js';
import * as travel from '@/services/server/controllers/travelController.js';
import requireAdmin from '@/services/server/Middleware/requireAdmin.js';
import {
  optionalAccount,
  optionalCustomer,
  requireAccount,
  requireCustomer,
  requireDriver,
  requireProvider,
} from '@/services/server/Middleware/requireCustomer.js';
import HttpError from '@/services/server/utils/HttpError.js';
import { ADMIN_COOKIE, CUSTOMER_COOKIE, sessionCookieOptions } from '@/lib/server/session';

type Controller = (
  request: ApiRequest,
  response: ApiResponse,
  next: (error?: unknown) => void,
) => unknown;

interface UploadedFile {
  field: string;
  name: string;
  buffer: Buffer;
}

interface ApiRequest {
  body: unknown;
  files: UploadedFile[];
  params: Record<string, string>;
  query: Record<string, string>;
  method: string;
  path: string;
  ip: string;
  origin: string;
  admin?: Record<string, unknown>;
  customer?: Record<string, unknown>;
  user?: Record<string, unknown>;
  get(name: string): string | undefined;
}

interface FilePayload {
  buffer: Buffer;
  contentType: string;
  fileName: string;
}

interface ApiResponse {
  statusCode: number;
  payload: unknown;
  file?: FilePayload;
  headersSent: boolean;
  status(code: number): ApiResponse;
  json(payload: unknown): ApiResponse;
  sendFile(file: FilePayload): ApiResponse;
}

interface ApiRoute {
  method: string;
  path: string;
  handler: Controller;
  middleware: Controller[];
  /** Accepts multipart/form-data (evidence files, driver documents). */
  upload?: boolean;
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

const adminRoute = (method: string, path: string, handler: Controller, upload = false): ApiRoute => ({
  method,
  path,
  handler,
  middleware: [requireAdmin],
  ...(upload ? { upload: true } : {}),
});

const accountRoute = (method: string, path: string, handler: Controller, upload = false): ApiRoute => ({
  method,
  path,
  handler,
  middleware: [requireAccount],
  upload,
});

const driverRoute = (method: string, path: string, handler: Controller, upload = false): ApiRoute => ({
  method,
  path,
  handler,
  middleware: [requireDriver],
  upload,
});

const providerRoute = (method: string, path: string, handler: Controller): ApiRoute => ({
  method,
  path,
  handler,
  middleware: [requireProvider],
});

const routes: ApiRoute[] = [
  publicRoute('GET', '/airports', airports.getAirports),
  publicRoute('GET', '/airports/:code', airports.getAirportByCode),
  publicRoute('GET', '/flights/search', flights.searchFlights),
  publicRoute('GET', '/flights/routes', flights.flightRoutes),
  publicRoute('GET', '/flights/checkout', flights.flightCheckout),
  customerRoute('POST', '/bookings', bookings.createBooking),
  customerRoute('GET', '/bookings/:reference', bookings.getBooking),
  customerRoute('POST', '/bookings/:reference/demo-payment', bookings.simulateDemoPayment),
  publicRoute('GET', '/payments/methods', bookings.paymentMethods),
  customerRoute('POST', '/bookings/:reference/payment', bookings.startGatewayPayment),
  customerRoute('POST', '/bookings/:reference/payment/verify', bookings.verifyGatewayPayment),
  publicRoute('GET', '/pricing', checkout.pricing),
  customerRoute('POST', '/payments/:service/:reference/start', checkout.start, optionalCustomer),
  customerRoute('POST', '/payments/:service/:reference/verify', checkout.verify, optionalCustomer),
  customerRoute('POST', '/payments/:service/:reference/demo', checkout.demo, optionalCustomer),
  customerRoute('POST', '/payments/:service/:reference/simulate', checkout.simulate),
  publicRoute('POST', '/customer/register', customers.registerCustomer),
  publicRoute('POST', '/customer/login', customers.loginCustomer),
  customerRoute('GET', '/customer/me', customers.customerProfile, optionalAccount),
  customerRoute('GET', '/customer/bookings', customers.customerTravelBookings),
  customerRoute('GET', '/customer/payments', customers.customerPayments),
  customerRoute('GET', '/customer/receipts/:reference', customers.customerReceipt),
  customerRoute('POST', '/customer/ratings', customers.rate),
  customerRoute('GET', '/customer/cancellations/:service/:reference', customers.previewCancellation),
  customerRoute('POST', '/customer/cancellations/:service/:reference', customers.cancelBooking),
  accountRoute('PUT', '/account/profile', customers.updateProfile),
  accountRoute('PUT', '/account/password', customers.changePassword),
  accountRoute('GET', '/account/notifications', customers.notifications),
  accountRoute('POST', '/account/notifications/read', customers.markNotificationsRead),
  accountRoute('GET', '/account/tickets', customers.tickets),
  accountRoute('POST', '/account/tickets', customers.openTicket, true),
  accountRoute('GET', '/account/tickets/:reference', customers.ticket),
  accountRoute('POST', '/account/tickets/:reference/replies', customers.replyToTicket, true),
  accountRoute('POST', '/account/tickets/:reference/close', customers.closeTicket),
  accountRoute('GET', '/account/attachments/:id', customers.ticketAttachment),
  publicRoute('GET', '/maps/search', ops.placeSearch),
  publicRoute('GET', '/maps/reverse', ops.placeReverse),
  publicRoute('POST', '/driver/register', ops.driverRegister),
  driverRoute('GET', '/driver/dashboard', ops.driverDashboard),
  driverRoute('PUT', '/driver/profile', ops.driverProfile),
  driverRoute('POST', '/driver/documents', ops.driverUploadDocument, true),
  driverRoute('GET', '/driver/documents/:id', ops.driverDocument),
  driverRoute('PUT', '/driver/availability', ops.driverAvailability),
  driverRoute('POST', '/driver/location', ops.driverLocation),
  driverRoute('GET', '/driver/rides', ops.driverHistory),
  driverRoute('POST', '/driver/rides/:reference/accept', ops.driverAccept),
  driverRoute('POST', '/driver/rides/:reference/reject', ops.driverReject),
  driverRoute('POST', '/driver/rides/:reference/status', ops.driverStatus),
  driverRoute('POST', '/driver/rides/:reference/hand-back', ops.driverHandBack),
  driverRoute('POST', '/driver/rides/:reference/no-show', ops.driverNoShow),
  publicRoute('POST', '/provider/register', ops.providerRegister),
  providerRoute('GET', '/provider/account', ops.providerAccount),
  providerRoute('PUT', '/provider/profile', ops.providerProfile),
  providerRoute('PUT', '/provider/operator', ops.providerOperator),
  providerRoute('GET', '/provider/buses', ops.providerBuses),
  providerRoute('POST', '/provider/buses', ops.providerCreateBus),
  providerRoute('PUT', '/provider/buses/:id', ops.providerUpdateBus),
  providerRoute('DELETE', '/provider/buses/:id', ops.providerDeactivateBus),
  providerRoute('GET', '/provider/routes', ops.providerRoutes),
  providerRoute('GET', '/provider/schedules', ops.providerSchedules),
  providerRoute('POST', '/provider/schedules', ops.providerCreateSchedule),
  providerRoute('PUT', '/provider/schedules/:id', ops.providerUpdateSchedule),
  providerRoute('POST', '/provider/schedules/:id/cancel', ops.providerCancelSchedule),
  providerRoute('GET', '/provider/bus-bookings', ops.providerBusBookings),
  providerRoute('GET', '/provider/hotels', ops.providerHotels),
  providerRoute('POST', '/provider/hotels', ops.providerCreateHotel),
  providerRoute('PUT', '/provider/hotels/:id', ops.providerUpdateHotel),
  providerRoute('DELETE', '/provider/hotels/:id', ops.providerDeactivateHotel),
  providerRoute('GET', '/provider/hotels/:hotelId/rooms', ops.providerRooms),
  providerRoute('POST', '/provider/hotels/:hotelId/rooms', ops.providerCreateRoom),
  providerRoute('PUT', '/provider/hotels/:hotelId/rooms/:roomId', ops.providerUpdateRoom),
  providerRoute('DELETE', '/provider/hotels/:hotelId/rooms/:roomId', ops.providerDeactivateRoom),
  providerRoute('GET', '/provider/reservations', ops.providerReservations),
  providerRoute('POST', '/provider/reservations/:id/payment', ops.providerRecordPayment),
  providerRoute('POST', '/provider/reservations/:id/cancel', ops.providerCancelReservation),
  providerRoute('GET', '/provider/report', ops.providerReport),
  publicRoute('GET', '/hotels', travel.getHotels),
  publicRoute('GET', '/hotels/cities', travel.getHotelCities),
  publicRoute('GET', '/hotels/:hotelId', travel.getHotelById),
  publicRoute('GET', '/hotels/:hotelId/rooms', travel.getHotelRooms),
  publicRoute('GET', '/hotels/:hotelId/availability', travel.getHotelAvailability),
  customerRoute('POST', '/hotels/reservations', travel.createHotelReservation),
  customerRoute('GET', '/hotels/reservations/:reference', travel.getHotelReservation),
  publicRoute('GET', '/taxis/routes', travel.getTaxiRoutes),
  publicRoute('GET', '/taxis/vehicles', travel.getTaxiVehicles),
  publicRoute('GET', '/taxis/routes/:slug', travel.getTaxiRouteBySlug),
  publicRoute('POST', '/taxis/quote', ops.quoteRide),
  customerRoute('POST', '/taxis/bookings', ops.requestRide),
  customerRoute('GET', '/taxis/bookings/:reference', ops.ride),
  customerRoute('PUT', '/taxis/bookings/:reference/cancel', ops.cancelRide),
  customerRoute('POST', '/taxis/bookings/:reference/retry', ops.retryRide),
  publicRoute('GET', '/buses/cities', buses.cities),
  publicRoute('GET', '/buses/suggestions', buses.suggestions),
  publicRoute('GET', '/buses/search', buses.search),
  publicRoute('GET', '/buses/schedules/:id', buses.schedule),
  customerRoute('POST', '/buses/bookings', buses.createBooking),
  customerRoute('GET', '/buses/bookings/:reference', buses.getBooking),
  publicRoute('GET', '/planner/status', planner.status),
  customerRoute('POST', '/planner/generate', planner.generate, optionalCustomer),
  customerRoute('GET', '/planner/plans', planner.listPlans),
  customerRoute('POST', '/planner/plans', planner.createPlan),
  customerRoute('GET', '/planner/plans/:id', planner.getPlan),
  customerRoute('PUT', '/planner/plans/:id', planner.updatePlan),
  customerRoute('DELETE', '/planner/plans/:id', planner.deletePlan),
  publicRoute('GET', '/testimonials', content.getTestimonials),
  publicRoute('GET', '/destinations', content.getDestinations),
  publicRoute('GET', '/popular-routes', content.getPopularRoutes),
  publicRoute('GET', '/banners', banners.activeBanners),
  publicRoute('GET', '/banners/:pageKey', banners.activeBanner),
  publicRoute('GET', '/media/banners/:name', banners.bannerImage),
  publicRoute('POST', '/newsletter', content.subscribe),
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
  adminRoute('PUT', '/admin/hotel-reservations/:id', adminPlatform.updateHotelReservation),
  adminRoute('GET', '/admin/taxi/routes', admin.adminTaxiRoutes),
  adminRoute('POST', '/admin/taxi/routes', admin.createAdminTaxiRoute),
  adminRoute('PUT', '/admin/taxi/routes/:id', admin.updateAdminTaxiRoute),
  adminRoute('DELETE', '/admin/taxi/routes/:id', admin.deleteAdminTaxiRoute),
  adminRoute('GET', '/admin/taxi/bookings', admin.adminTaxiBookings),
  adminRoute('GET', '/admin/dispatch', ops.adminDispatch),
  adminRoute('GET', '/admin/dispatch/:id/drivers', ops.adminDispatchDrivers),
  adminRoute('POST', '/admin/dispatch/:id/assign', ops.adminDispatchAssign),
  adminRoute('POST', '/admin/dispatch/:id/redispatch', ops.adminDispatchRetry),
  adminRoute('POST', '/admin/dispatch/:id/cancel', ops.adminDispatchCancel),
  adminRoute('GET', '/admin/drivers', ops.adminDrivers),
  adminRoute('POST', '/admin/drivers', ops.adminCreateDriver),
  adminRoute('GET', '/admin/drivers/:id', ops.adminDriver),
  adminRoute('PUT', '/admin/drivers/:id/review', ops.adminReviewDriver),
  adminRoute('PUT', '/admin/drivers/:id/status', ops.adminSetDriverStatus),
  adminRoute('PUT', '/admin/drivers/:id/service', ops.adminAssignDriverVehicleType),
  adminRoute('PUT', '/admin/driver-documents/:id', ops.adminReviewDocument),
  adminRoute('GET', '/admin/driver-documents/:id/file', ops.adminDriverDocument),
  adminRoute('GET', '/admin/providers', ops.adminProviders),
  adminRoute('PUT', '/admin/providers/:id/review', ops.adminReviewProvider),
  adminRoute('POST', '/admin/providers/:id/link', ops.adminLinkListing),
  adminRoute('GET', '/admin/refunds', ops.adminRefunds),
  adminRoute('PUT', '/admin/refunds/:id', ops.adminDecideRefund),
  adminRoute('GET', '/admin/transactions', ops.adminTransactions),
  adminRoute('GET', '/admin/transactions/:reference', ops.adminReceipt),
  adminRoute('GET', '/admin/support', ops.adminSupport),
  adminRoute('GET', '/admin/support/:id', ops.adminSupportTicket),
  adminRoute('PUT', '/admin/support/:id', ops.adminSupportUpdate),
  adminRoute('GET', '/admin/support/attachments/:id', ops.adminSupportAttachment),
  adminRoute('GET', '/admin/ratings', ops.adminServiceRatings),
  adminRoute('GET', '/admin/settings/operations', ops.operationsSettings),
  adminRoute('PUT', '/admin/settings/operations', ops.saveOperationsSettings),
  adminRoute('GET', '/admin/cancellations/:service/:id', ops.adminCancelPreview),
  adminRoute('POST', '/admin/cancellations/:service/:id', ops.adminCancel),
  adminRoute('GET', '/admin/bus-bookings', adminPlatform.busBookings),
  adminRoute('PUT', '/admin/bus-bookings/:id', adminPlatform.updateBusBooking),
  adminRoute('GET', '/admin/all-bookings', adminPlatform.allBookings),
  adminRoute('GET', '/admin/all-bookings/:service/:reference', adminPlatform.bookingDetail),
  adminRoute('GET', '/admin/catalog/:entity', adminPlatform.catalogList),
  adminRoute('POST', '/admin/catalog/:entity', adminPlatform.catalogCreate),
  adminRoute('PUT', '/admin/catalog/:entity/:id', adminPlatform.catalogUpdate),
  adminRoute('DELETE', '/admin/catalog/:entity/:id', adminPlatform.catalogDeactivate),
  adminRoute('GET', '/admin/settings/pricing', adminPlatform.pricing),
  adminRoute('PUT', '/admin/settings/pricing', adminPlatform.savePricing),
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
  adminRoute('GET', '/admin/testimonials', content.adminTestimonials),
  adminRoute('GET', '/admin/testimonials/:id', content.adminTestimonial),
  adminRoute('POST', '/admin/testimonials', content.saveTestimonial),
  adminRoute('PUT', '/admin/testimonials/:id', content.saveTestimonial),
  adminRoute('DELETE', '/admin/testimonials/:id', content.deleteTestimonial),
  adminRoute('GET', '/admin/banners', banners.adminBanners),
  adminRoute('POST', '/admin/banners', banners.createBanner),
  adminRoute('POST', '/admin/banners/upload', banners.uploadBannerImage, true),
  adminRoute('PUT', '/admin/banners/:id', banners.updateBanner),
  adminRoute('PUT', '/admin/banners/:id/status', banners.setBannerStatus),
  adminRoute('DELETE', '/admin/banners/:id', banners.deleteBanner),
  adminRoute('GET', '/admin/newsletter-subscribers', content.adminSubscribers),
  adminRoute('DELETE', '/admin/newsletter-subscribers/:id', content.deleteSubscriber),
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
  'driver/register': CUSTOMER_COOKIE,
  'provider/register': CUSTOMER_COOKIE,
};

function isCrossSiteWrite(request: NextRequest) {
  if (request.method === 'GET') return false;
  if (request.headers.get('sec-fetch-site') === 'cross-site') return true;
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
    sendFile(file) {
      this.file = file;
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

/** MySQL/driver codes meaning the database itself is unreachable or misconfigured. */
const DATABASE_UNAVAILABLE = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'ETIMEDOUT',
  'ECONNRESET',
  'PROTOCOL_CONNECTION_LOST',
  'ER_ACCESS_DENIED_ERROR',
  'ER_HOST_NOT_PRIVILEGED',
  'ER_BAD_DB_ERROR',
  'ER_CON_COUNT_ERROR',
]);
const SCHEMA_OUT_OF_DATE = new Set(['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR']);

function errorResponse(error: unknown, method: string, path: string) {
  const value = typeof error === 'object' && error !== null ? error : {};
  const code = 'code' in value ? String(value.code) : 'Error';
  const ownStatus =
    'status' in value && typeof value.status === 'number' ? value.status : null;
  const ownMessage = error instanceof HttpError ? error.message : null;

  let status = ownStatus ?? 500;
  let message = 'Tripzo could not complete the request. Please try again.';
  if (DATABASE_UNAVAILABLE.has(code)) {
    status = 503;
    message = 'Tripzo’s database is unavailable right now. Please try again shortly.';
  } else if (ownMessage && status < 500) {
    message = ownMessage;
  } else if (ownMessage && (status === 502 || status === 503)) {
    message = ownMessage;
  }

  const detail = error instanceof Error ? error.message : undefined;
  console.error('Tripzo API request failed', {
    method,
    path,
    code,
    status,
    ...(status >= 500 ? { detail } : {}),
    ...(SCHEMA_OUT_OF_DATE.has(code) ? { hint: 'Run `npm run db:migrate`.' } : {}),
    ...(DATABASE_UNAVAILABLE.has(code) ? { hint: 'Check DB_* settings in .env.local and run `npm run db:check`.' } : {}),
  });
  return NextResponse.json({ success: false, message }, { status });
}

function clearCookie(response: NextResponse, name: string) {
  response.cookies.set(name, '', { ...sessionCookieOptions(0), sameSite: 'lax' });
}

const MAX_UPLOAD_REQUEST_BYTES = 16 * 1024 * 1024;

/** Form fields become the body (strings); files are read into memory for the storage helper to check. */
async function readMultipartBody(request: NextRequest) {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    return { body: await readJsonBody(request), files: [] as UploadedFile[] };
  }
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (!declaredLength) throw new HttpError(411, 'Upload size is required.');
  if (declaredLength > MAX_UPLOAD_REQUEST_BYTES) throw new HttpError(413, 'Uploads can be at most 15 MB in total.');
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, 'The upload could not be read. Please try again.');
  }
  const body: Record<string, string> = {};
  const files: UploadedFile[] = [];
  for (const [field, value] of form.entries()) {
    if (typeof value === 'string') {
      if (value.length > 10_000) throw new HttpError(413, 'A form field is too long.');
      body[field] = value;
    } else if (value.size > 0) {
      if (files.length >= 5) throw new HttpError(400, 'Too many files.');
      files.push({ field, name: value.name, buffer: Buffer.from(await value.arrayBuffer()) });
    }
  }
  return { body, files };
}

async function readJsonBody(request: NextRequest, maxBytes = 50 * 1024) {
  if (request.method === 'GET' || request.method === 'HEAD') return {};
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) return {};

  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > maxBytes) throw new HttpError(413, 'Request body is too large.');

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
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
    files: [],
    params,
    query: Object.fromEntries(request.nextUrl.searchParams.entries()),
    method: request.method,
    path: `/api${path}`,
    ip: forwardFor || 'unknown',
    origin: request.nextUrl.origin,
    get: (name) => headers.get(name) || undefined,
  };
  const syntheticResponse = makeResponse();

  try {
    if (route.upload) {
      const { body, files } = await readMultipartBody(request);
      syntheticRequest.body = body;
      syntheticRequest.files = files;
    } else {
      // A saved trip plan (up to 14 days of itinerary) is the one body allowed to be larger.
      syntheticRequest.body = await readJsonBody(request, path.startsWith('/planner/plans') ? 200 * 1024 : undefined);
    }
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

    if (syntheticResponse.file) {
      const { buffer, contentType, fileName } = syntheticResponse.file;
      const safeName = fileName.replace(/[^\w.\- ]+/g, '').slice(0, 120) || 'file';
      const publicBannerImage = path.startsWith('/media/banners/');
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'content-type': contentType,
          'content-length': String(buffer.length),
          'content-disposition': `${/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(contentType) ? 'inline' : 'attachment'}; filename="${safeName}"`,
          'cache-control': publicBannerImage ? 'public, max-age=31536000, immutable' : 'private, no-store',
          'x-content-type-options': 'nosniff',
          'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        },
      });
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
