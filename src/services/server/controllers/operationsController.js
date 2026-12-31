import HttpError from "../utils/HttpError.js";
import AdminManagement, { intId } from "../models/AdminManagement.js";
import Driver from "../models/Driver.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import Settings from "../models/Settings.js";
import { createRateLimiter } from "../utils/rateLimiter.js";
import { adminCancelBooking, adminCancellationPreview } from "../services/cancellations.js";
import {
  adminDriverDetail,
  driverDocumentFile,
  registerDriver,
  reviewDriver,
  reviewDriverDocument,
  assignDriverVehicleType,
  setAdminDriverStatus,
  setAvailability,
  updateDriverLocation,
  updateDriverProfile,
  uploadDriverDocument,
} from "../services/drivers.js";
import { reversePlace, searchPlaces } from "../services/maps.js";
import * as providers from "../services/providers.js";
import { adminRatings } from "../services/ratings.js";
import { decideRefund, listRefunds } from "../services/refunds.js";
import { adminTicket, adminTickets, adminUpdateTicket, attachmentFile } from "../services/support.js";
import * as dispatch from "../services/taxiDispatch.js";

const send = (handler, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: (await handler(req)) ?? null });
  } catch (error) {
    next(error);
  }
};

const sendFile = (handler) => async (req, res, next) => {
  try {
    res.sendFile(await handler(req));
  } catch (error) {
    next(error);
  }
};

/** Responds with the session token so the API layer can set the cookie (it strips the token from the body). */
const startSession = (handler) => async (req, res, next) => {
  try {
    const { token, user } = await handler(req);
    res.status(201).json({ success: true, token, user: { ...user, home: user.role === "driver" ? "/driver" : "/provider" } });
  } catch (error) {
    next(error);
  }
};

const recordId = (value) => {
  const id = intId(value);
  if (!id) throw new HttpError(400, "Invalid record ID.");
  return id;
};

const audit = (req, action, entity, id, description) => AdminManagement.audit(req.admin.id, req, action, entity, id, description);

/* ---------- Maps (address search for the taxi page and driver app) ---------- */

const mapLimiter = createRateLimiter({ limit: 60, windowMs: 10 * 60 * 1000, message: "Too many address searches." });
const quoteLimiter = createRateLimiter({ limit: 60, windowMs: 10 * 60 * 1000, message: "Too many fare checks." });

export const placeSearch = send((req) => {
  mapLimiter(`maps:${req.ip}`);
  return searchPlaces(req.query.q);
});

export const placeReverse = send((req) => {
  mapLimiter(`maps:${req.ip}`);
  return reversePlace(Number(req.query.lat), Number(req.query.lng));
});

/* ---------- Taxi rides (customers) ---------- */

export const quoteRide = send((req) => {
  quoteLimiter(`quote:${req.ip}`);
  return dispatch.quoteRide(req.body);
});
export const requestRide = send((req) => dispatch.requestRide(req.body, req.customer, req.get("Idempotency-Key")), 201);
export const ride = send((req) => dispatch.customerRide(req.customer.id, req.params.reference));
export const cancelRide = send((req) => dispatch.cancelRideForCustomer(req.customer.id, req.params.reference, req.body?.reason));
export const retryRide = send((req) => dispatch.retryRide(req.customer.id, req.params.reference));

/* ---------- Drivers ---------- */

export const driverRegister = startSession((req) => registerDriver(req.body));
export const driverDashboard = send((req) => dispatch.driverDashboard(req.user.id));
export const driverProfile = send((req) => updateDriverProfile(req.user.id, req.body));
export const driverUploadDocument = send((req) => uploadDriverDocument(req.user.id, req.body, req.files), 201);
export const driverDocument = sendFile((req) => driverDocumentFile(req.params.id, req.user.id));
export const driverAvailability = send((req) => setAvailability(req.user.id, req.body));
export const driverLocation = send((req) => updateDriverLocation(req.user.id, req.body));
export const driverAccept = send((req) => dispatch.acceptRide(req.user.id, req.params.reference));
export const driverReject = send((req) => dispatch.rejectRide(req.user.id, req.params.reference));
export const driverStatus = send((req) => dispatch.updateRideStatus(req.user.id, req.params.reference, req.body));
export const driverHandBack = send((req) => dispatch.driverCancelRide(req.user.id, req.params.reference, req.body?.reason));
export const driverNoShow = send((req) => dispatch.reportNoShow(req.user.id, req.params.reference, req.body?.note));
export const driverHistory = send((req) => dispatch.driverRideHistory(req.user.id));

/* ---------- Providers ---------- */

export const providerRegister = startSession((req) => providers.registerProvider(req.body));
export const providerAccount = send((req) => providers.providerAccount(req.user.id));
export const providerProfile = send((req) => providers.updateProviderProfile(req.user.id, req.body));
export const providerOperator = send((req) => providers.saveOperatorProfile(req.user.id, req.body));
export const providerBuses = send((req) => providers.providerBuses(req.user.id));
export const providerCreateBus = send((req) => providers.saveProviderBus(req.user.id, req.body), 201);
export const providerUpdateBus = send((req) => providers.saveProviderBus(req.user.id, req.body, req.params.id));
export const providerDeactivateBus = send((req) => providers.deactivateProviderBus(req.user.id, req.params.id));
export const providerRoutes = send(() => providers.busRoutesForProviders());
export const providerSchedules = send((req) => providers.providerSchedules(req.user.id));
export const providerCreateSchedule = send((req) => providers.saveProviderSchedule(req.user.id, req.body), 201);
export const providerUpdateSchedule = send((req) => providers.saveProviderSchedule(req.user.id, req.body, req.params.id));
export const providerCancelSchedule = send((req) => providers.providerCancelDeparture(req.user.id, req.params.id, req.body?.reason));
export const providerBusBookings = send((req) => providers.providerBusBookings(req.user.id, req.query));
export const providerHotels = send((req) => providers.providerHotels(req.user.id));
export const providerCreateHotel = send((req) => providers.saveProviderHotel(req.user.id, req.body), 201);
export const providerUpdateHotel = send((req) => providers.saveProviderHotel(req.user.id, req.body, req.params.id));
export const providerDeactivateHotel = send((req) => providers.deactivateProviderHotel(req.user.id, req.params.id));
export const providerRooms = send((req) => providers.providerRooms(req.user.id, req.params.hotelId));
export const providerCreateRoom = send((req) => providers.saveProviderRoom(req.user.id, req.params.hotelId, req.body), 201);
export const providerUpdateRoom = send((req) => providers.saveProviderRoom(req.user.id, req.params.hotelId, req.body, req.params.roomId));
export const providerDeactivateRoom = send((req) => providers.deactivateProviderRoom(req.user.id, req.params.hotelId, req.params.roomId));
export const providerReservations = send((req) => providers.providerReservations(req.user.id));
export const providerRecordPayment = send((req) => providers.recordPropertyPayment(req.user.id, req.params.id));
export const providerCancelReservation = send((req) => providers.providerCancelReservation(req.user.id, req.params.id, req.body?.reason));
export const providerReport = send((req) => providers.providerReport(req.user.id));

/* ---------- Administrators ---------- */

export const adminDrivers = send(() => Driver.adminList());
export const adminDriver = send((req) => adminDriverDetail(req.params.id));
export const adminCreateDriver = send(async (req) => {
  const { user } = await registerDriver(req.body);
  const driver = await Driver.byUserId(user.id);
  await audit(req, "create", "taxi_driver", driver?.id, `Driver account created for ${user.email}`);
  return user;
}, 201);
export const adminReviewDriver = send(async (req) => {
  const result = await reviewDriver(req.admin.id, req.params.id, req.body);
  await audit(req, `driver_${req.body?.decision}`, "taxi_driver", result.id, `Driver ${result.fullName}: ${result.approvalStatus}`);
  return result;
});
export const adminSetDriverStatus = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await setAdminDriverStatus(id, req.body);
  await audit(req, "driver_status", "taxi_driver", id, `Driver account set to ${result.status}`);
  return result;
});
export const adminAssignDriverVehicleType = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await assignDriverVehicleType(req.admin.id, id, req.body);
  await audit(req, "driver_service_assignment", "taxi_driver", id, `Driver assigned to taxi vehicle type #${req.body?.vehicleTypeId}`);
  return result;
});
export const adminReviewDocument = send(async (req) => {
  const result = await reviewDriverDocument(req.params.id, req.body);
  await audit(req, "document_review", "driver_document", recordId(req.params.id), `Driver document ${req.body?.status}`);
  return result;
});
export const adminDriverDocument = sendFile((req) => driverDocumentFile(req.params.id, null));

export const adminProviders = send(() => providers.adminProviders());
export const adminReviewProvider = send(async (req) => {
  const result = await providers.reviewProvider(req.admin.id, req.params.id, req.body);
  await audit(req, `provider_${req.body?.decision}`, "service_provider", result?.id, `Provider ${result?.businessName}: ${result?.approvalStatus}`);
  return result;
});
export const adminLinkListing = send(async (req) => {
  const result = await providers.linkListing(req.params.id, req.body);
  await audit(req, "link_listing", "service_provider", result.id, `Listing #${result.listingId} linked to provider`);
  return result;
});

export const adminDispatch = send((req) => dispatch.adminRides({ scope: String(req.query.scope || "attention") }));
export const adminDispatchDrivers = send((req) => dispatch.availableDriversForRide(recordId(req.params.id)));
export const adminDispatchAssign = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await dispatch.adminAssignDriver(id, recordId(req.body?.driverId));
  await audit(req, "assign_driver", "taxi_booking", id, `Ride offered to driver #${req.body?.driverId}`);
  return result;
});
export const adminDispatchRetry = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await dispatch.adminRedispatch(id);
  await audit(req, "redispatch", "taxi_booking", id, "Driver search restarted");
  return result;
});
export const adminDispatchCancel = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await dispatch.adminCancelRide(req.admin.id, id, req.body?.reason);
  await audit(req, "cancel", "taxi_booking", id, `Ride cancelled: ${String(req.body?.reason || "").slice(0, 200)}`);
  return result;
});

export const adminRefunds = send((req) => listRefunds({ status: ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : "" }));
export const adminDecideRefund = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await decideRefund(req.admin.id, id, req.body || {});
  await audit(req, `refund_${result.status}`, "refund_request", id, `Refund ${result.refundReference} ${result.status} (simulated)`);
  return result;
});

const TRANSACTION_STATUSES = ["PENDING", "SUCCESS", "FAILED", "CANCELLED", "REFUND_PENDING", "REFUNDED"];
export const adminTransactions = send((req) =>
  PaymentTransaction.listAll({
    status: TRANSACTION_STATUSES.includes(req.query.status) ? req.query.status : "",
    bookingType: ["flight", "hotel", "taxi", "bus"].includes(req.query.bookingType) ? req.query.bookingType : "",
    search: String(req.query.search || "").trim().slice(0, 80),
  }),
);
export const adminReceipt = send((req) => PaymentTransaction.receipt(String(req.params.reference || "").toUpperCase(), null));

export const adminSupport = send((req) => adminTickets(req.query, req.admin.id));
export const adminSupportTicket = send((req) => adminTicket(req.params.id));
export const adminSupportUpdate = send(async (req) => {
  const result = await adminUpdateTicket(req.admin.id, req.params.id, req.body);
  await audit(req, "support_update", "support_ticket", result.id, `Ticket ${result.reference}: ${result.status}`);
  return result;
});
export const adminSupportAttachment = sendFile((req) => attachmentFile(req.params.id, null));

export const adminServiceRatings = send(() => adminRatings());

export const operationsSettings = send(() => Settings.operations());
export const saveOperationsSettings = send(async (req) => {
  const saved = await Settings.saveOperations(req.body);
  await audit(req, "update", "operations_settings", null, "Dispatch and cancellation settings updated");
  return saved;
});

export const adminCancelPreview = send((req) => adminCancellationPreview(req.params.service, recordId(req.params.id)));
export const adminCancel = send(async (req) => {
  const id = recordId(req.params.id);
  const result = await adminCancelBooking(req.params.service, id, req.body || {});
  await audit(req, "cancel", `${req.params.service}_booking`, id, `Cancelled (${req.body?.refund || "policy"} refund): ${String(req.body?.reason || "").slice(0, 200)}`);
  return result;
});
