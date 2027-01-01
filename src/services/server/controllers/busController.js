import BusBooking from "../models/BusBooking.js";
import HttpError from "../utils/HttpError.js";

const send = (handler, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: await handler(req) });
  } catch (error) {
    next(error);
  }
};

const busReference = (req) => {
  const reference = String(req.params.reference || "").trim().toUpperCase();
  if (!/^BUS-[A-F0-9]{24}$/.test(reference)) throw new HttpError(404, "Bus booking not found.");
  return reference;
};

/** Bus tickets belong to the signed-in customer who booked them; anyone else gets a plain "not found". */
async function ownReference(req) {
  const reference = busReference(req);
  const owner = await BusBooking.ownerId(reference);
  if (owner === undefined || owner !== req.customer.id) throw new HttpError(404, "Bus booking not found.");
  return reference;
}

export const cities = send(() => BusBooking.cities());
export const search = send((req) => BusBooking.search(req.query));
export const suggestions = send((req) => BusBooking.suggestions(req.query));
export const schedule = send((req) => BusBooking.schedule(req.params.id, req.query.date || null));
export const createBooking = send(
  (req) => BusBooking.create(req.body, { customerId: req.customer.id, idempotencyKey: req.get("Idempotency-Key") }),
  201,
);
export const getBooking = send(async (req) => {
  const booking = await BusBooking.getByReference(await ownReference(req));
  if (!booking) throw new HttpError(404, "Bus booking not found.");
  return booking;
});
