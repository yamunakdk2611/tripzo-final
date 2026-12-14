import Settings from "../models/Settings.js";
import {
  assertCheckoutOwner,
  checkoutAdapter,
  checkoutReference,
  completeSimulatedPayment,
  demoPayment,
  startPayment,
  verifyPayment,
} from "../services/checkout.js";

const target = async (req) => {
  const adapter = checkoutAdapter(req.params.service);
  const reference = checkoutReference(adapter, req.params.reference);
  await assertCheckoutOwner(adapter, reference, req.customer?.id);
  return { adapter, reference };
};

/** Public fee rates so booking screens can preview the same totals the API will charge. */
export async function pricing(_req, res, next) {
  try {
    res.json({ success: true, data: await Settings.pricing() });
  } catch (error) {
    next(error);
  }
}

export async function start(req, res, next) {
  try {
    const { adapter, reference } = await target(req);
    res.status(201).json({ success: true, data: await startPayment(adapter, reference, req.body?.provider, req.origin) });
  } catch (error) {
    next(error);
  }
}

export async function verify(req, res, next) {
  try {
    const { adapter, reference } = await target(req);
    res.json({ success: true, data: await verifyPayment(adapter, reference, req.body || {}) });
  } catch (error) {
    next(error);
  }
}

export async function demo(req, res, next) {
  try {
    const { adapter, reference } = await target(req);
    res.json({ success: true, data: await demoPayment(adapter, reference) });
  } catch (error) {
    next(error);
  }
}

/** The customer's answer on the simulated payment screen: approve, decline or cancel. */
export async function simulate(req, res, next) {
  try {
    const { adapter, reference } = await target(req);
    res.json({ success: true, data: await completeSimulatedPayment(adapter, reference, req.body || {}) });
  } catch (error) {
    next(error);
  }
}
