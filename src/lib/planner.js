/** Trip planner options and limits, shared by the planner form and the server-side validation. */

export const PLANNER_LIMITS = {
  requestChars: 1000,
  placeChars: 100,
  minDays: 1,
  maxDays: 14,
  maxTravelers: 12,
  maxBudget: 10_000_000,
  maxInterests: 6,
  daysAheadMax: 365,
  titleChars: 160,
};

export const PLANNER_CURRENCIES = ['NPR', 'USD', 'INR'];

export const TRAVEL_STYLES = [
  { value: 'budget', label: 'Budget', hint: 'Local buses, guesthouses and teahouses' },
  { value: 'standard', label: 'Standard', hint: 'Tourist buses, mid-range hotels' },
  { value: 'comfort', label: 'Comfort', hint: 'Private transport, good hotels' },
  { value: 'luxury', label: 'Luxury', hint: 'Flights where possible, top hotels' },
];

export const INTERESTS = [
  { value: 'trekking', label: 'Trekking' },
  { value: 'culture', label: 'Culture & heritage' },
  { value: 'nature', label: 'Nature & lakes' },
  { value: 'wildlife', label: 'Wildlife' },
  { value: 'adventure', label: 'Adventure sports' },
  { value: 'spiritual', label: 'Temples & monasteries' },
  { value: 'food', label: 'Food' },
  { value: 'photography', label: 'Photography' },
  { value: 'relaxation', label: 'Relaxation' },
];

export const TRANSPORT_PREFERENCES = [
  { value: 'any', label: 'Whatever suits the route' },
  { value: 'bus', label: 'Bus or shared jeep' },
  { value: 'flight', label: 'Fly where possible' },
  { value: 'private', label: 'Private car or jeep' },
];

export const TRAVEL_MODES = {
  bus: 'Bus',
  tourist_bus: 'Tourist bus',
  jeep: 'Shared jeep',
  private_vehicle: 'Private car or jeep',
  flight: 'Flight',
  taxi: 'Taxi',
  walk: 'On foot',
  trek: 'Trek',
  boat: 'Boat',
  none: 'No travel',
};

export const ACTIVITY_TIMES = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  full_day: 'All day',
};

export const BUDGET_LINES = [
  { key: 'transport', label: 'Transport' },
  { key: 'accommodation', label: 'Accommodation' },
  { key: 'food', label: 'Food' },
  { key: 'activities', label: 'Activities & guides' },
  { key: 'permitsAndFees', label: 'Permits & entry fees' },
  { key: 'other', label: 'Other' },
];

/** Total of the budget lines; the server and the edit form both use it so the total always matches the lines. */
export function budgetTotal(budget) {
  if (!budget) return 0;
  return BUDGET_LINES.reduce((sum, line) => sum + (Number(budget[line.key]) || 0), 0);
}
