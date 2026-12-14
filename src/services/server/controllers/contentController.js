import AdminManagement, { intId } from "../models/AdminManagement.js";
import Content, { TESTIMONIAL_SERVICES } from "../models/Content.js";
import Explore from "../models/Explore.js";
import HttpError from "../utils/HttpError.js";

const handle = (fn, status = () => 200) => async (req, res, next) => {
  try {
    const data = await fn(req);
    return res.status(status(req)).json({ success: true, data: data ?? null });
  } catch (error) {
    return next(error);
  }
};

const recordId = (req) => {
  const id = intId(req.params.id);
  if (!id) throw new HttpError(400, "Invalid record ID.");
  return id;
};

export const getTestimonials = handle((req) => {
  const service = String(req.query.service || "");
  if (service && !TESTIMONIAL_SERVICES.includes(service)) throw new HttpError(400, "Unknown service.");
  return Content.publishedTestimonials(service);
});

export const getDestinations = handle(() => Explore.destinations());
export const getPopularRoutes = handle(() => Explore.popularRoutes());

export const subscribe = handle(async (req) => {
  await Content.subscribe(req.body || {});
  return { subscribed: true };
}, () => 201);

export const adminTestimonials = handle(() => Content.listTestimonials());
export const adminTestimonial = handle((req) => Content.getTestimonial(recordId(req)));

export const saveTestimonial = handle(async (req) => {
  const id = req.params.id ? recordId(req) : null;
  const saved = await Content.saveTestimonial(req.body || {}, id);
  await AdminManagement.audit(req.admin.id, req, id ? "update" : "create", "testimonial", saved, "Testimonial saved");
  return { id: saved };
}, (req) => (req.params.id ? 200 : 201));

export const deleteTestimonial = handle(async (req) => {
  const id = recordId(req);
  await Content.deleteTestimonial(id);
  await AdminManagement.audit(req.admin.id, req, "delete", "testimonial", id, "Testimonial deleted");
  return { id };
});

export const adminSubscribers = handle(() => Content.listSubscribers());

export const deleteSubscriber = handle(async (req) => {
  const id = recordId(req);
  await Content.deleteSubscriber(id);
  await AdminManagement.audit(req.admin.id, req, "delete", "newsletter_subscriber", id, "Newsletter subscriber removed");
  return { id };
});
