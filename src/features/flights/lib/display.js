import { formatDate } from '@/lib/format';

export const FLIGHT_STEPS = ['Flight', 'Passengers', 'Review', 'Payment', 'Itinerary'];
export const MAX_SEATED = 9;

export const CABIN_LABELS = {
  economy: 'Economy',
  premium_economy: 'Premium economy',
  business: 'Business',
  first: 'First',
};

export const PASSENGER_LABELS = { ADULT: 'Adult', CHILD: 'Child', INFANT: 'Infant' };

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "Daily", or the weekdays in order: "Mon, Wed, Fri". */
export function operatingDaysLabel(days) {
  if (!days?.length) return null;
  if (WEEK.every((day) => days.includes(day))) return 'Daily';
  return WEEK.filter((day) => days.includes(day))
    .map((day) => day.slice(0, 3))
    .join(', ');
}

/** "Runs daily until 31 Mar 2027" or "One-off flight". */
export function scheduleValidity(flight) {
  if (flight.validFrom === flight.validUntil) return 'One-off flight on this date';
  const days = operatingDaysLabel(flight.operatingDays);
  if (!flight.validUntil) return `${days || 'Daily'} from ${formatDate(flight.validFrom)} · no end date`;
  return `${days ? `${days === 'Daily' ? 'Daily' : days}, ` : ''}${formatDate(flight.validFrom)} – ${formatDate(flight.validUntil)}`;
}

export const dayOffsetLabel = (offset) => (offset > 0 ? `+${offset}` : '');

export function baggageLabel(kg, cabinKg) {
  const parts = [];
  if (kg !== null && kg !== undefined) parts.push(kg ? `${kg} kg checked` : 'No checked bag');
  if (cabinKg !== null && cabinKg !== undefined) parts.push(`${cabinKg} kg cabin`);
  return parts.length ? parts.join(' · ') : 'Baggage not stated';
}

/** Party size from URL parameters, clamped to what the API accepts. `passengers` is the old adults-only parameter. */
export function partyFromParams(params) {
  const count = (key, min, max, fallback) => Math.min(max, Math.max(min, Number.parseInt(params.get(key) ?? '', 10) || fallback));
  const adults = count('adults', 1, MAX_SEATED, count('passengers', 1, MAX_SEATED, 1));
  const children = Math.min(count('children', 0, MAX_SEATED - 1, 0), MAX_SEATED - adults);
  const infants = Math.min(count('infants', 0, MAX_SEATED, 0), adults);
  return { adults, children, infants };
}

export function partyLabel({ adults, children, infants }) {
  const parts = [`${adults} adult${adults === 1 ? '' : 's'}`];
  if (children) parts.push(`${children} child${children === 1 ? '' : 'ren'}`);
  if (infants) parts.push(`${infants} infant${infants === 1 ? '' : 's'}`);
  return parts.join(', ');
}
