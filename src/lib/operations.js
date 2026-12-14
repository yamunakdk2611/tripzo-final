/**
 * Business rules an administrator can tune under Settings. The server reads them from app_settings
 * (key "ops.<name>") and falls back to these defaults; the Settings page shows the same labels and limits.
 */
export const OPERATIONS_SETTINGS = [
  {
    key: 'taxi.matchRadiusKm',
    group: 'Taxi dispatch',
    label: 'Driver search radius (km)',
    hint: 'Only online drivers within this distance of the pickup are offered a ride.',
    defaultValue: 10,
    min: 1,
    max: 100,
  },
  {
    key: 'taxi.offerSeconds',
    group: 'Taxi dispatch',
    label: 'Time a driver has to accept (seconds)',
    hint: 'After this the offer expires and the next nearest driver is tried.',
    defaultValue: 45,
    min: 15,
    max: 600,
  },
  {
    key: 'taxi.searchMinutes',
    group: 'Taxi dispatch',
    label: 'Give up searching after (minutes)',
    hint: 'A ride nobody accepted in this time is marked “No driver found” for the customer and the dispatch desk.',
    defaultValue: 5,
    min: 1,
    max: 60,
  },
  {
    key: 'taxi.locationFreshMinutes',
    group: 'Taxi dispatch',
    label: 'Driver location counts as current for (minutes)',
    hint: 'Drivers whose last location is older than this are not matched.',
    defaultValue: 5,
    min: 1,
    max: 60,
  },
  {
    key: 'taxi.scheduleLeadMinutes',
    group: 'Taxi dispatch',
    label: 'Start searching for scheduled rides (minutes before pickup)',
    hint: 'Rides booked for later wait until this long before the pickup time.',
    defaultValue: 20,
    min: 5,
    max: 240,
  },
  {
    key: 'taxi.commissionPercent',
    group: 'Taxi dispatch',
    label: 'Tripzo commission on completed rides (%)',
    hint: 'Shown to drivers as the platform fee; the rest is the driver’s earning.',
    defaultValue: 0,
    min: 0,
    max: 50,
  },
  {
    key: 'cancellation.busCutoffHours',
    group: 'Cancellations',
    label: 'Bus and jeep tickets: refundable until (hours before departure)',
    hint: 'Paid tickets cancelled later than this are cancelled without a refund.',
    defaultValue: 6,
    min: 0,
    max: 168,
  },
  {
    key: 'cancellation.busRefundPercent',
    group: 'Cancellations',
    label: 'Bus and jeep tickets: refund (% of the amount paid)',
    hint: 'Refunds are simulated and still need an administrator’s approval.',
    defaultValue: 100,
    min: 0,
    max: 100,
  },
];

export const OPERATIONS_DEFAULTS = Object.fromEntries(OPERATIONS_SETTINGS.map((setting) => [setting.key, setting.defaultValue]));
