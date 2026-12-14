import TripPlan from "../models/TripPlan.js";
import HttpError from "../utils/HttpError.js";
import { createRateLimiter } from "../utils/rateLimiter.js";
import { Planner, inventoryForPlan, totalsFor } from "../services/planner.js";
import { plannerConfigured } from "../services/aiPlanner.js";
import { TRIPZO_REF, firstIssue, preferencesSchema, savePlanSchema } from "../services/plannerSchemas.js";
import { INTERESTS, PLANNER_CURRENCIES, PLANNER_LIMITS, TRANSPORT_PREFERENCES, TRAVEL_STYLES } from "../../../lib/planner.js";

const send = (handler, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json({ success: true, data: await handler(req) });
  } catch (error) {
    next(error);
  }
};

// Each plan is a paid AI call, so visitors get a small allowance and signed-in travellers a larger one.
const guestLimit = createRateLimiter({ limit: 5, windowMs: 15 * 60_000, message: "You’ve planned several trips in a short time." });
const customerLimit = createRateLimiter({ limit: 20, windowMs: 60 * 60_000, message: "You’ve planned several trips in a short time." });
// The visitor key is the forwarded client address, which a client can spoof, so visitors together also share a ceiling.
const allGuestsLimit = createRateLimiter({ limit: 60, windowMs: 60 * 60_000, message: "The trip planner is busy right now." });

function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (!result.success) throw new HttpError(400, firstIssue(result.error).message);
  return result.data;
}

/** The preferences stored with a plan: only known keys with sane values (the JSON comes from the browser). */
function storedPreferences(input) {
  const value = input && typeof input === "object" ? input : {};
  const text = (field, max) => (typeof value[field] === "string" ? value[field].trim().slice(0, max) : "");
  const count = (field, max) => (Number.isInteger(value[field]) && value[field] >= 1 && value[field] <= max ? value[field] : null);
  const oneOf = (field, options) => (options.includes(value[field]) ? value[field] : null);
  const budget = Number(value.budget);
  return {
    request: text("request", PLANNER_LIMITS.requestChars),
    origin: text("origin", PLANNER_LIMITS.placeChars),
    destination: text("destination", PLANNER_LIMITS.placeChars),
    days: count("days", PLANNER_LIMITS.maxDays),
    startDate: /^\d{4}-\d{2}-\d{2}$/.test(String(value.startDate || "")) ? value.startDate : null,
    travelers: count("travelers", PLANNER_LIMITS.maxTravelers) ?? 1,
    budget: value.budget !== null && value.budget !== "" && Number.isFinite(budget) && budget >= 0 && budget <= PLANNER_LIMITS.maxBudget ? budget : null,
    currency: oneOf("currency", PLANNER_CURRENCIES) ?? "NPR",
    style: oneOf("style", TRAVEL_STYLES.map((style) => style.value)) ?? "standard",
    interests: Array.isArray(value.interests)
      ? value.interests.filter((interest) => INTERESTS.some((option) => option.value === interest)).slice(0, PLANNER_LIMITS.maxInterests)
      : [],
    transport: oneOf("transport", TRANSPORT_PREFERENCES.map((option) => option.value)) ?? "any",
  };
}

function savedPlanInput(body) {
  const input = parse(savePlanSchema, body);
  for (const option of input.plan.transportOptions) {
    if (option.tripzoRef !== null && !TRIPZO_REF.test(option.tripzoRef)) option.tripzoRef = null;
  }
  return input;
}

async function withInventory(saved) {
  const preferences = { ...saved.preferences, startDate: saved.startDate };
  return { ...saved, inventory: await inventoryForPlan(saved.plan, preferences), totals: totalsFor(saved.plan, preferences) };
}

export const status = send(() => Planner.status());

export const generate = send(async (req) => {
  const input = parse(preferencesSchema, req.body);
  if (plannerConfigured()) {
    if (req.customer) customerLimit(`customer:${req.customer.id}`);
    else {
      guestLimit(`ip:${req.ip}`);
      allGuestsLimit("all-guests");
    }
  }
  return Planner.generate(input);
});

export const listPlans = send((req) => TripPlan.listForUser(req.customer.id));

export const getPlan = send(async (req) => withInventory(await TripPlan.getForUser(req.customer.id, req.params.id)));

export const createPlan = send(async (req) => {
  const input = savedPlanInput(req.body);
  const saved = await TripPlan.create(req.customer.id, { ...input, preferences: storedPreferences(input.preferences) });
  return withInventory(saved);
}, 201);

export const updatePlan = send(async (req) => {
  const input = savedPlanInput(req.body);
  return withInventory(await TripPlan.update(req.customer.id, req.params.id, input));
});

export const deletePlan = send((req) => TripPlan.remove(req.customer.id, req.params.id));
