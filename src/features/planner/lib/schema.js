import { z } from 'zod';

import { addDays, todayInNepal } from '@/lib/format';
import { PLANNER_LIMITS as LIMITS } from '@/lib/planner';

const optionalCount = (min, max, label) =>
  z.union([
    z.literal(''),
    z.coerce.number().int(`${label} must be a whole number.`).min(min, `${label}: at least ${min}.`).max(max, `${label}: at most ${max}.`),
  ]);

/** Mirrors the server's checks so most mistakes show next to the field before anything is sent. */
export const plannerFormSchema = z
  .object({
    request: z.string().trim().max(LIMITS.requestChars, `Keep the description under ${LIMITS.requestChars} characters.`),
    origin: z.string().trim().max(LIMITS.placeChars, 'That place name is too long.'),
    destination: z.string().trim().max(LIMITS.placeChars, 'That place name is too long.'),
    days: optionalCount(LIMITS.minDays, LIMITS.maxDays, 'Days'),
    startDate: z
      .string()
      .refine((value) => !value || value >= todayInNepal(), 'The start date can’t be in the past.')
      .refine((value) => !value || value <= addDays(todayInNepal(), LIMITS.daysAheadMax), 'Plan trips up to a year ahead.'),
    travelers: optionalCount(1, LIMITS.maxTravelers, 'Travellers'),
    budget: z.union([z.literal(''), z.coerce.number().min(0, 'The budget can’t be negative.').max(LIMITS.maxBudget, 'That budget is too large.')]),
    currency: z.string(),
    style: z.string(),
    interests: z.array(z.string()).max(LIMITS.maxInterests, `Pick up to ${LIMITS.maxInterests} interests.`),
    transport: z.string(),
  })
  .refine((value) => value.request || value.destination, {
    message: 'Describe your trip, or fill in at least the destination below.',
    path: ['request'],
  });

export const EMPTY_PLANNER_FORM = {
  request: '',
  origin: '',
  destination: '',
  days: '',
  startDate: '',
  travelers: '',
  budget: '',
  currency: '',
  style: '',
  interests: [],
  transport: '',
};

/** Form values for a set of resolved preferences, so "adjust and plan again" starts from what was used. */
export function formValuesFrom(preferences) {
  if (!preferences) return EMPTY_PLANNER_FORM;
  return {
    request: preferences.request || '',
    origin: preferences.origin || '',
    destination: preferences.destination || '',
    days: preferences.days ?? '',
    startDate: preferences.startDate && preferences.startDate >= todayInNepal() ? preferences.startDate : '',
    travelers: preferences.travelers ?? '',
    budget: preferences.budget ?? '',
    currency: preferences.currency || '',
    style: preferences.style || '',
    interests: preferences.interests || [],
    transport: preferences.transport || '',
  };
}
