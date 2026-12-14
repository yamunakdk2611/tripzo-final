import "server-only";

import PlannerInventory, { inventoryForPrompt } from "../models/PlannerInventory.js";
import HttpError from "../utils/HttpError.js";
import { extractPreferences, generatePlan, plannerConfigured, plannerModel } from "./aiPlanner.js";
import { TRIPZO_REF } from "./plannerSchemas.js";
import { addDays, isIsoDate, todayInNepal } from "../../../lib/format.js";
import { PLANNER_LIMITS as LIMITS, TRAVEL_STYLES, budgetTotal } from "../../../lib/planner.js";

const INCOMPLETE = "The AI planner returned an incomplete itinerary. Please try again.";
const DEFAULT_ORIGIN = "Kathmandu";

const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : value);
const clipNumber = (value, max) => (typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : null);
const money = (value) => Math.round((clipNumber(value, LIMITS.maxBudget * 10) ?? 0) * 100) / 100;
const moneyOrNull = (value) => (value === null || value === undefined ? null : money(value));

/** Form fields win; the free-text request fills what the form left empty; sensible defaults fill the rest. */
async function resolvePreferences(input, today) {
  const resolved = { ...input };
  const notes = [];
  const missingCore = !input.destination || !input.days || !input.origin;

  if (input.request && missingCore) {
    const { output } = await extractPreferences({ request: input.request, today });
    if (!output.isTravelRequest) {
      throw new HttpError(422, "Describe the trip you’d like to plan, for example “5 days in Pokhara from Kathmandu”.");
    }
    if (output.destinationInNepal === false && !input.destination) {
      throw new HttpError(422, "Tripzo plans trips within Nepal. Choose a destination in Nepal.");
    }
    resolved.origin ||= clip(output.origin || "", LIMITS.placeChars);
    resolved.destination ||= clip(output.destination || "", LIMITS.placeChars);
    resolved.days ??= output.days && output.days >= LIMITS.minDays && output.days <= LIMITS.maxDays ? output.days : null;
    if (!resolved.startDate && output.startDate && isIsoDate(output.startDate)) {
      const latest = addDays(today, LIMITS.daysAheadMax);
      if (output.startDate >= today && output.startDate <= latest) resolved.startDate = output.startDate;
    }
    resolved.travelers ??= output.travelers && output.travelers >= 1 && output.travelers <= LIMITS.maxTravelers ? output.travelers : null;
    resolved.budget ??= output.budget !== null && output.budget >= 0 && output.budget <= LIMITS.maxBudget ? output.budget : null;
    resolved.currency ??= output.currency;
    resolved.style ??= output.style;
    resolved.transport ??= output.transport;
    if (!resolved.interests.length) resolved.interests = output.interests.slice(0, LIMITS.maxInterests);

    const question = output.question ? clip(output.question, 200) : null;
    if (!resolved.destination) throw Object.assign(new HttpError(422, question || "Where would you like to go?"), { field: "destination" });
    if (!resolved.days) throw Object.assign(new HttpError(422, question || "How many days is the trip?"), { field: "days" });
  }

  if (!resolved.destination) throw Object.assign(new HttpError(400, "Choose a destination."), { field: "destination" });
  if (!resolved.days) throw Object.assign(new HttpError(400, "Choose how many days the trip lasts."), { field: "days" });
  if (!resolved.origin) {
    resolved.origin = DEFAULT_ORIGIN;
    notes.push(`No starting point was given, so the plan starts in ${DEFAULT_ORIGIN}.`);
  }
  if (!resolved.startDate) notes.push("No travel dates were given, so the plan isn’t tied to a season; check weather and road conditions for your dates.");
  resolved.travelers ??= 1;
  resolved.currency ??= "NPR";
  resolved.style ??= "standard";
  resolved.transport ??= "any";
  return { preferences: resolved, notes };
}

function promptPreferences(preferences) {
  const style = TRAVEL_STYLES.find((option) => option.value === preferences.style);
  return {
    ...preferences,
    endDate: preferences.startDate ? addDays(preferences.startDate, preferences.days - 1) : null,
    style: style ? `${style.label}: ${style.hint}` : preferences.style,
  };
}

/**
 * Keeps the AI plan inside what Tripzo can show and save: exactly the requested days, Tripzo links only to
 * inventory that was actually offered, and every text and list within the saved-plan limits.
 */
export function normalizePlan(plan, { days, hotelIds, refs }) {
  if (!Array.isArray(plan.days) || plan.days.length < days) throw new HttpError(502, INCOMPLETE);
  return {
    inNepal: plan.inNepal,
    outOfScopeReason: plan.outOfScopeReason ? clip(plan.outOfScopeReason, 300) : null,
    title: clip(plan.title, LIMITS.titleChars) || "Your Nepal trip",
    summary: clip(plan.summary, 1200),
    origin: clip(plan.origin, LIMITS.placeChars),
    destination: clip(plan.destination, LIMITS.placeChars),
    bestTimeNote: plan.bestTimeNote ? clip(plan.bestTimeNote, 400) : null,
    days: plan.days.slice(0, days).map((day, index) => ({
      day: index + 1,
      title: clip(day.title, 160) || `Day ${index + 1}`,
      overnight: clip(day.overnight, 120),
      travel: day.travel
        ? {
            from: clip(day.travel.from, LIMITS.placeChars),
            to: clip(day.travel.to, LIMITS.placeChars),
            mode: day.travel.mode,
            hours: clipNumber(day.travel.hours, 48),
            distanceKm: clipNumber(day.travel.distanceKm, 3000),
            notes: clip(day.travel.notes, 400),
          }
        : null,
      activities: day.activities
        .filter((activity) => activity.title?.trim())
        .slice(0, 8)
        .map((activity) => ({ time: activity.time, title: clip(activity.title, 160), details: clip(activity.details, 600) })),
      stay: day.stay
        ? {
            suggestion: clip(day.stay.suggestion, 240),
            tripzoHotelId: hotelIds.has(day.stay.tripzoHotelId) ? day.stay.tripzoHotelId : null,
            costPerNight: moneyOrNull(day.stay.costPerNight),
          }
        : null,
      meals: { notes: clip(day.meals?.notes || "", 300), costPerPerson: moneyOrNull(day.meals?.costPerPerson) },
    })),
    transportOptions: plan.transportOptions.slice(0, 8).map((option) => ({
      mode: option.mode,
      route: clip(option.route, 160),
      hours: clipNumber(option.hours, 48),
      costPerPerson: moneyOrNull(option.costPerPerson),
      notes: clip(option.notes, 400),
      tripzoRef: option.tripzoRef && TRIPZO_REF.test(option.tripzoRef) && refs.has(option.tripzoRef) ? option.tripzoRef : null,
    })),
    budget: {
      transport: money(plan.budget.transport),
      accommodation: money(plan.budget.accommodation),
      food: money(plan.budget.food),
      activities: money(plan.budget.activities),
      permitsAndFees: money(plan.budget.permitsAndFees),
      other: money(plan.budget.other),
      notes: clip(plan.budget.notes, 600),
    },
    permits: plan.permits.slice(0, 8).map((permit) => ({ name: clip(permit.name, 120), cost: moneyOrNull(permit.cost), notes: clip(permit.notes, 400) })),
    tips: plan.tips.slice(0, 12).map((tip) => clip(tip, 400)),
    restrictions: plan.restrictions.slice(0, 12).map((item) => clip(item, 400)),
    assumptions: plan.assumptions.slice(0, 12).map((item) => clip(item, 300)),
  };
}

export function totalsFor(plan, preferences) {
  const estimatedTotal = budgetTotal(plan.budget);
  const budget = preferences?.budget ?? null;
  return {
    estimatedTotal,
    currency: preferences?.currency || "NPR",
    budget,
    withinBudget: budget === null || budget === undefined ? null : estimatedTotal <= Number(budget),
    perPerson: Math.round(estimatedTotal / Math.max(1, Number(preferences?.travelers) || 1)),
  };
}

/** Tripzo inventory to show next to a plan: what matches the route now, plus any hotel the plan names. */
export async function inventoryForPlan(plan, preferences) {
  const inventory = await PlannerInventory.forTrip({
    origin: preferences?.origin || plan.origin,
    destination: preferences?.destination || plan.destination,
    // A plan whose dates have passed still shows what Tripzo offers on the route, just not for those dates.
    startDate: preferences?.startDate && preferences.startDate >= todayInNepal() ? preferences.startDate : null,
    days: plan.days.length,
    travelers: Number(preferences?.travelers) || 1,
  });
  const listed = new Set(inventory.hotels.map((hotel) => hotel.id));
  const named = plan.days.map((day) => day.stay?.tripzoHotelId).filter((id) => id && !listed.has(id));
  const extra = await PlannerInventory.hotelsByIds(named);
  return { ...inventory, hotels: [...inventory.hotels, ...extra] };
}

export const Planner = {
  status() {
    return { available: plannerConfigured(), provider: "Claude (Anthropic)", model: plannerConfigured() ? plannerModel() : null };
  },

  async generate(input) {
    if (!plannerConfigured()) {
      throw new HttpError(503, "The trip planner isn’t set up on this Tripzo server yet. Explore flights, buses and stays in the meantime.");
    }
    const today = todayInNepal();
    const { preferences, notes } = await resolvePreferences(input, today);
    const inventory = await PlannerInventory.forTrip(preferences);
    const { output, model } = await generatePlan({
      preferences: promptPreferences(preferences),
      inventory: inventoryForPrompt(inventory),
      today,
    });
    if (!output.inNepal) {
      throw new HttpError(422, clip(output.outOfScopeReason, 300) || "Tripzo plans trips within Nepal. Choose a destination in Nepal.");
    }
    const plan = normalizePlan(output, {
      days: preferences.days,
      hotelIds: new Set(inventory.hotels.map((hotel) => hotel.id)),
      refs: new Set([...inventory.buses, ...inventory.flights, ...inventory.taxis].map((item) => item.ref)),
    });
    plan.assumptions = [...notes, ...plan.assumptions].slice(0, 12);
    return {
      preferences,
      plan,
      inventory,
      totals: totalsFor(plan, preferences),
      model,
      generatedAt: new Date().toISOString(),
    };
  },
};
