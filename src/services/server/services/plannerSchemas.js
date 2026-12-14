// The Anthropic SDK's structured-output helper takes zod v4 schemas (zod 3.25 ships v4 under "zod/v4").
import { z } from "zod/v4";

import { isIsoDate, todayInNepal, addDays } from "../../../lib/format.js";
import {
  ACTIVITY_TIMES,
  INTERESTS,
  PLANNER_CURRENCIES,
  PLANNER_LIMITS as LIMITS,
  TRANSPORT_PREFERENCES,
  TRAVEL_MODES,
  TRAVEL_STYLES,
} from "../../../lib/planner.js";

const STYLES = TRAVEL_STYLES.map((style) => style.value);
const INTEREST_VALUES = INTERESTS.map((interest) => interest.value);
const TRANSPORT = TRANSPORT_PREFERENCES.map((option) => option.value);
const MODES = Object.keys(TRAVEL_MODES);
const TIMES = Object.keys(ACTIVITY_TIMES);
export const TRIPZO_REF = /^(hotel|bus|flight|taxi):[A-Za-z0-9 .>'-]{1,120}$/;

const blankToNull = (value) => (value === "" || value === undefined ? null : value);
const place = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().max(LIMITS.placeChars, `Keep place names under ${LIMITS.placeChars} characters.`),
);

/** What the planner form sends. Everything except the request text or destination is optional. */
export const preferencesSchema = z
  .object({
    request: z.preprocess(
      (value) => (typeof value === "string" ? value.trim() : value ?? ""),
      z.string().max(LIMITS.requestChars, `Keep the description under ${LIMITS.requestChars} characters.`),
    ),
    origin: place.default(""),
    destination: place.default(""),
    days: z.preprocess(
      blankToNull,
      z.coerce
        .number()
        .int("Number of days must be a whole number.")
        .min(LIMITS.minDays, `Plan at least ${LIMITS.minDays} day.`)
        .max(LIMITS.maxDays, `Plans can cover up to ${LIMITS.maxDays} days.`)
        .nullable(),
    ),
    startDate: z.preprocess(
      blankToNull,
      z
        .string()
        .refine(isIsoDate, "Choose a valid start date.")
        .refine((date) => date >= todayInNepal(), "The start date can’t be in the past.")
        .refine((date) => date <= addDays(todayInNepal(), LIMITS.daysAheadMax), "Plan trips up to a year ahead.")
        .nullable(),
    ),
    // Left empty, these come from the description (or a default) instead of overriding it.
    travelers: z.preprocess(
      blankToNull,
      z.coerce
        .number()
        .int("Number of travellers must be a whole number.")
        .min(1, "At least one traveller.")
        .max(LIMITS.maxTravelers, `Up to ${LIMITS.maxTravelers} travellers.`)
        .nullable(),
    ),
    budget: z.preprocess(
      blankToNull,
      z.coerce.number().min(0, "The budget can’t be negative.").max(LIMITS.maxBudget, "That budget is too large.").nullable(),
    ),
    currency: z.preprocess(blankToNull, z.enum(PLANNER_CURRENCIES).nullable()),
    style: z.preprocess(blankToNull, z.enum(STYLES).nullable()),
    interests: z.array(z.enum(INTEREST_VALUES)).max(LIMITS.maxInterests, `Pick up to ${LIMITS.maxInterests} interests.`).default([]),
    transport: z.preprocess(blankToNull, z.enum(TRANSPORT).nullable()),
  })
  .strict()
  .refine((value) => value.request || value.destination, {
    message: "Describe your trip or choose a destination.",
    path: ["request"],
  });

/** First, optional call: read the free-text request when the form leaves the destination, origin or length out. */
export const extractionSchema = z.object({
  isTravelRequest: z.boolean(),
  destinationInNepal: z.boolean().nullable(),
  origin: z.string().nullable(),
  destination: z.string().nullable(),
  days: z.number().int().nullable(),
  startDate: z.string().nullable(),
  travelers: z.number().int().nullable(),
  budget: z.number().nullable(),
  currency: z.enum(PLANNER_CURRENCIES).nullable(),
  style: z.enum(STYLES).nullable(),
  interests: z.array(z.enum(INTEREST_VALUES)),
  transport: z.enum(TRANSPORT).nullable(),
  question: z.string().nullable(),
});

/**
 * The itinerary. `capped` adds length limits for plans a traveller saves or edits (that JSON comes from the
 * browser); the AI's own output is checked without them so a long but valid answer is not thrown away.
 */
function planSchema(capped) {
  const text = (max) => (capped ? z.string().trim().max(max) : z.string());
  const amount = z.number().min(0).max(LIMITS.maxBudget * 10);
  const list = (item, max) => (capped ? z.array(item).max(max) : z.array(item));

  return z.object({
    inNepal: z.boolean(),
    outOfScopeReason: text(300).nullable(),
    title: capped ? z.string().trim().min(1, "Give the plan a title.").max(LIMITS.titleChars) : z.string(),
    summary: text(1200),
    origin: text(LIMITS.placeChars),
    destination: text(LIMITS.placeChars),
    bestTimeNote: text(400).nullable(),
    days: list(
      z.object({
        day: z.number().int().min(1).max(LIMITS.maxDays),
        title: capped ? z.string().trim().min(1, "Each day needs a title.").max(160) : z.string(),
        overnight: text(120),
        travel: z
          .object({
            from: text(LIMITS.placeChars),
            to: text(LIMITS.placeChars),
            mode: z.enum(MODES),
            hours: z.number().min(0).max(48).nullable(),
            distanceKm: z.number().min(0).max(3000).nullable(),
            notes: text(400),
          })
          .nullable(),
        activities: list(
          z.object({
            time: z.enum(TIMES),
            title: capped ? z.string().trim().min(1, "Each activity needs a title.").max(160) : z.string(),
            details: text(600),
          }),
          8,
        ),
        stay: z
          .object({
            suggestion: text(240),
            tripzoHotelId: z.number().int().positive().nullable(),
            costPerNight: amount.nullable(),
          })
          .nullable(),
        meals: z.object({ notes: text(300), costPerPerson: amount.nullable() }),
      }),
      LIMITS.maxDays,
    ),
    transportOptions: list(
      z.object({
        mode: z.enum(MODES),
        route: text(160),
        hours: z.number().min(0).max(48).nullable(),
        costPerPerson: amount.nullable(),
        notes: text(400),
        tripzoRef: z.string().nullable(),
      }),
      8,
    ),
    budget: z.object({
      transport: amount,
      accommodation: amount,
      food: amount,
      activities: amount,
      permitsAndFees: amount,
      other: amount,
      notes: text(600),
    }),
    permits: list(z.object({ name: text(120), cost: amount.nullable(), notes: text(400) }), 8),
    tips: list(text(400), 12),
    restrictions: list(text(400), 12),
    assumptions: list(text(300), 12),
  });
}

export const aiPlanSchema = planSchema(false);
export const savedPlanSchema = planSchema(true);

/** Body of POST /planner/plans and PUT /planner/plans/:id. */
export const savePlanSchema = z
  .object({
    title: z.string().trim().min(1, "Give the plan a title.").max(LIMITS.titleChars),
    startDate: z.preprocess(blankToNull, z.string().refine(isIsoDate, "Choose a valid start date.").nullable()),
    preferences: z.record(z.string(), z.unknown()).optional(),
    plan: savedPlanSchema,
    model: z.string().max(80).nullable().optional(),
    generatedAt: z.string().max(40).nullable().optional(),
  })
  .strict();

/** First validation message, for a 400 the planner form can show next to the right field. */
export function firstIssue(error) {
  const issue = error.issues?.[0];
  if (!issue) return { message: "Check the trip details and try again.", field: null };
  return { message: issue.message, field: issue.path?.[0] ? String(issue.path[0]) : null };
}
