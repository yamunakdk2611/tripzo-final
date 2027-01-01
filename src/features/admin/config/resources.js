import { formatDate } from '@/lib/format';
import { DAYS, options } from '@/features/admin/utils/fields';

const active = (row) => row.active === 1 || row.active === true;

const STATUS_BOOKING = options('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'COMPLETED');
const STATUS_TAXI = options('REQUESTED', 'SEARCHING_DRIVER', 'NO_DRIVER_FOUND', 'DRIVER_ASSIGNED', 'ACCEPTED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'PENDING', 'CONFIRMED', 'ON_TRIP');
const STATUS_HOTEL = options('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

/** Cancelling has its own endpoints: they apply the refund policy and tell the customer why. */
const REASON_FIELD = { name: 'reason', label: 'Reason (the customer sees this)', type: 'textarea', required: true, maxLength: 255 };
const cancelAction = (path, when) => ({
  key: 'cancel', label: 'Cancel booking', title: 'Cancel this booking', method: 'POST', path, when, success: 'Booking cancelled',
  fields: [
    REASON_FIELD,
    { name: 'refund', label: 'Refund', type: 'select', required: true, fromRow: () => 'policy', wide: true, options: [
      { value: 'policy', label: 'Follow the cancellation policy' },
      { value: 'full', label: 'Refund everything paid' },
      { value: 'none', label: 'No refund' },
    ] },
  ],
});

/* ---------- Flights ---------- */
const CABINS = [
  { value: 'economy', label: 'Economy' },
  { value: 'premium_economy', label: 'Premium economy' },
  { value: 'business', label: 'Business' },
  { value: 'first', label: 'First' },
];

const flightFields = [
  { name: 'flightNumber', label: 'Flight number', type: 'text', required: true, placeholder: 'U4-601', maxLength: 15 },
  { name: 'airlineId', label: 'Airline', type: 'select', lookup: 'airlines', numeric: true, required: true, filter: active, optionLabel: (row) => `${row.name} (${row.code})` },
  { name: 'departureAirportId', label: 'From airport', type: 'select', lookup: 'airports', numeric: true, required: true, filter: active, optionLabel: (row) => `${row.city} — ${row.name} (${row.code})` },
  { name: 'arrivalAirportId', label: 'To airport', type: 'select', lookup: 'airports', numeric: true, required: true, filter: active, optionLabel: (row) => `${row.city} — ${row.name} (${row.code})` },
  { name: 'departureAt', label: 'Schedule start and departure time', type: 'datetime-local', required: true, hint: 'The first date the schedule may run, and the local departure time.' },
  { name: 'arrivalAt', label: 'Arrival (local time)', type: 'datetime-local', required: true, hint: 'Local arrival time for the schedule. Use the following date for an overnight flight.' },
  { name: 'effectiveUntil', label: 'Runs until', type: 'date', hint: 'Optional last date. Leave empty to keep the schedule active until it is cancelled or deactivated.' },
  { name: 'operatingDays', label: 'Operating days', type: 'days', hint: 'Leave empty to operate daily from the first departure date. Select specific days to restrict the schedule.', wide: true },
  { name: 'scheduleStatus', label: 'Schedule status', type: 'select', options: options('scheduled', 'cancelled', 'completed') },
  { name: 'aircraft', label: 'Aircraft', type: 'text', maxLength: 80, placeholder: 'ATR 72-500' },
  { name: 'baggageKg', label: 'Checked baggage (kg)', type: 'number', min: 0, max: 100, step: '1', hint: 'Default for fares that don’t set their own.' },
  { name: 'cabinBaggageKg', label: 'Cabin baggage (kg)', type: 'number', min: 0, max: 30, step: '1' },
  { name: 'seatCapacity', label: 'Seats Tripzo may sell', type: 'number', required: true, min: 1, max: 900, step: '1', hint: 'Required to publish a bookable schedule. Tripzo’s demo allocation per travel date, not the airline’s live availability.' },
  { name: 'seatRows', label: 'Seat rows', type: 'number', min: 1, max: 99, step: '1' },
  { name: 'seatColumns', label: 'Seat layout', type: 'text', maxLength: 14, placeholder: 'AB-CD', hint: 'Letters per row, a dash for each aisle. Leave both empty to skip seat selection.' },
  { name: 'dataSource', label: 'Schedule source', type: 'text', maxLength: 255, placeholder: 'Buddha Air published timetable', wide: true, hint: 'Who published this schedule. Defaults to “Tripzo admin”.' },
  { name: 'sourceUrl', label: 'Source link', type: 'url', placeholder: 'https://', wide: true },
  { name: 'sourceCheckedOn', label: 'Source checked on', type: 'date', hint: 'With a source link, search shows the schedule as checked on this date.' },
];

/* ---------- Fares ---------- */
const fareFields = [
  { name: 'flightId', label: 'Flight schedule', type: 'select', lookup: 'flights', numeric: true, required: true, createOnly: true, optionLabel: (row) => `${row.flightNumber} · ${row.fromCode} → ${row.toCode} · from ${formatDate(String(row.departureAt).slice(0, 10))}` },
  { name: 'cabinClass', label: 'Cabin', type: 'select', required: true, options: CABINS },
  { name: 'fareType', label: 'Fare name', type: 'text', required: true, maxLength: 50, placeholder: 'Economy saver' },
  { name: 'amount', label: 'Adult fare', type: 'number', required: true, min: 0, step: '1', hint: 'Per adult, one way. Child and infant prices follow the rates in Settings.' },
  { name: 'currency', label: 'Currency', type: 'text', required: true, maxLength: 3, placeholder: 'NPR' },
  { name: 'fareSource', label: 'Where this price came from', type: 'text', required: true, wide: true, placeholder: 'Airline fare sheet received 1 Dec 2026' },
  { name: 'fareStatus', label: 'Fare status', type: 'select', required: true, options: options('unverified', 'published', 'expired'), hint: 'Only published fares can be booked; unverified fares show as estimates.' },
  { name: 'verifyFare', label: 'I verified this fare against the source details above', type: 'checkbox', wide: true, hint: 'Required to publish a new fare or to republish after changing its amount or source.' },
  { name: 'validFrom', label: 'Valid from', type: 'datetime-local' },
  { name: 'validUntil', label: 'Valid until', type: 'datetime-local' },
  { name: 'checkedBaggageKg', label: 'Checked baggage (kg)', type: 'number', min: 0, max: 100, step: '1', hint: 'Empty = the schedule’s allowance.' },
  { name: 'cabinBaggageKg', label: 'Cabin baggage (kg)', type: 'number', min: 0, max: 30, step: '1' },
  { name: 'refundable', label: 'Refundable', type: 'checkbox' },
  { name: 'cancellationPolicy', label: 'Cancellation and refund rules', type: 'textarea', maxLength: 1000, placeholder: 'As stated by the airline for this fare.' },
  { name: 'bookingConditions', label: 'Booking conditions', type: 'textarea', maxLength: 1000, placeholder: 'For example: name changes not allowed.' },
];

/* ---------- Hotels ---------- */
const hotelFields = [
  { name: 'name', label: 'Hotel name', type: 'text', required: true, wide: true },
  { name: 'address', label: 'Address', type: 'text', required: true, wide: true },
  { name: 'city', label: 'City', type: 'text', required: true },
  { name: 'country', label: 'Country', type: 'text', required: true },
  { name: 'countryCode', label: 'Country code', type: 'text', required: true, maxLength: 2, placeholder: 'NP' },
  { name: 'starRating', label: 'Star rating', type: 'select', numeric: true, options: [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? 's' : ''}` })), placeholder: 'Not rated' },
  { name: 'rating', label: 'Guest rating (0–5)', type: 'number', min: 0, max: 5, step: '0.1' },
  { name: 'description', label: 'Description', type: 'textarea', wide: true },
  { name: 'imageUrl', label: 'Main image', type: 'text', maxLength: 1000, wide: true, placeholder: 'https://', hint: 'An http(s) address or a site image such as /images/destinations/pokhara.jpg.' },
  { name: 'checkInTime', label: 'Check-in from', type: 'time', clearable: true },
  { name: 'checkOutTime', label: 'Check-out by', type: 'time', clearable: true },
  { name: 'cancellationPolicy', label: 'Cancellation policy', type: 'textarea', maxLength: 1000, clearable: true, hint: 'Shown to guests before they reserve. Use the hotel’s own terms.' },
  { name: 'freeCancellationHours', label: 'Free cancellation (hours before check-in)', type: 'number', min: 0, max: 2160, step: '1', clearable: true, hint: 'Decides the refund for money already paid. Leave empty if the hotel offers no free cancellation.' },
  { name: 'phone', label: 'Phone', type: 'text' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'website', label: 'Website', type: 'url' },
  { name: 'latitude', label: 'Latitude', type: 'number', step: 'any' },
  { name: 'longitude', label: 'Longitude', type: 'number', step: 'any' },
  { name: 'status', label: 'Visible to guests', type: 'checkbox', fromRow: (row) => row.status === 'active' },
];

/* ---------- Taxi ---------- */
const taxiRouteFields = [
  { name: 'pickupLocation', label: 'Pickup', type: 'text', required: true },
  { name: 'destination', label: 'Destination', type: 'text', required: true },
  { name: 'description', label: 'Description', type: 'textarea', wide: true },
  { name: 'fare', label: 'Fare', type: 'number', required: true, min: 0, step: '1' },
  { name: 'currency', label: 'Currency', type: 'text', maxLength: 3, placeholder: 'NPR' },
  { name: 'estimatedMinutes', label: 'Estimated minutes', type: 'number', min: 1, max: 1440, step: '1' },
  { name: 'estimatedDistanceKm', label: 'Distance (km)', type: 'number', min: 0, step: 'any' },
  { name: 'maxPassengers', label: 'Max passengers', type: 'number', min: 1, max: 20, step: '1' },
  { name: 'vehicleType', label: 'Vehicle type', type: 'text', placeholder: 'Standard Taxi' },
  { name: 'pickupLat', label: 'Pickup latitude', type: 'number', min: -90, max: 90, step: 'any', hint: 'All four map points are needed before customers can book the route.' },
  { name: 'pickupLng', label: 'Pickup longitude', type: 'number', min: -180, max: 180, step: 'any' },
  { name: 'dropoffLat', label: 'Drop-off latitude', type: 'number', min: -90, max: 90, step: 'any' },
  { name: 'dropoffLng', label: 'Drop-off longitude', type: 'number', min: -180, max: 180, step: 'any' },
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
];

const taxiVehicleFields = [
  { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 100, wide: true },
  { name: 'description', label: 'Description', type: 'text', maxLength: 255, wide: true, hint: 'Shown to customers when they choose this vehicle.' },
  { name: 'passengerCapacity', label: 'Passengers', type: 'number', required: true, min: 1, max: 20, step: '1' },
  { name: 'luggageCapacity', label: 'Bags', type: 'number', min: 0, max: 20, step: '1' },
  { name: 'baseFare', label: 'Extra charge', type: 'number', min: 0, step: '0.01', hint: 'Added to the taxi route’s fare. Leave these three at 0 to charge the route’s fare only.' },
  { name: 'perKmRate', label: 'Extra per km', type: 'number', min: 0, step: '0.01' },
  { name: 'perMinuteRate', label: 'Extra per minute', type: 'number', min: 0, step: '0.01' },
  { name: 'currency', label: 'Currency', type: 'text', required: true, maxLength: 3, placeholder: 'NPR', hint: 'Must match the currency of the taxi routes.' },
  { name: 'sortOrder', label: 'Sort order', type: 'number', step: '1', hint: 'Lower numbers show first.' },
  { name: 'status', label: 'Status', type: 'select', required: true, options: options('active', 'inactive') },
];

/* ---------- Buses ---------- */
const catalog = (entity) => `admin/catalog/${entity}`;
const STOP_TYPES = [
  { value: 'both', label: 'Pickup & drop-off' },
  { value: 'boarding', label: 'Pickup only' },
  { value: 'dropping', label: 'Drop-off only' },
  { value: 'rest', label: 'Rest stop (no pickup)' },
];
const isActive = (row) => row.status === 'active';

const destinationFields = [
  { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 120 },
  { name: 'slug', label: 'Slug', type: 'text', required: true, maxLength: 80, placeholder: 'pokhara', hint: 'Lowercase letters, numbers and hyphens.' },
  { name: 'region', label: 'Region', type: 'text', maxLength: 120, placeholder: 'Gandaki Province' },
  { name: 'bestTime', label: 'Best time to visit', type: 'text', maxLength: 160, placeholder: 'October–November and March–April' },
  { name: 'summary', label: 'Summary', type: 'textarea', required: true, maxLength: 600, hint: 'State only what the source page says.' },
  { name: 'sourceUrl', label: 'Source page', type: 'url', maxLength: 1000, wide: true, placeholder: 'https://ntb.gov.np/…', hint: 'The official page the summary is based on. Shown on the card.' },
  { name: 'airportCode', label: 'Nearest airport code', type: 'text', maxLength: 3, placeholder: 'PKR', hint: 'Offers flights only while this airport is active and has schedules.' },
  { name: 'hotelCity', label: 'Hotel city', type: 'text', maxLength: 100, hint: 'Must match the city of listed hotels exactly.' },
  { name: 'busCity', label: 'Bus destination city', type: 'text', maxLength: 100, hint: 'Must match a bus route’s destination city.' },
  { name: 'imageUrl', label: 'Image', type: 'text', maxLength: 1000, wide: true, placeholder: '/images/destinations/pokhara.jpg', hint: 'A path under /images/ or an https address you have the right to use.' },
  { name: 'imageAlt', label: 'Image description', type: 'text', maxLength: 255, wide: true },
  { name: 'imageCredit', label: 'Image credit', type: 'text', maxLength: 255, placeholder: 'Photographer · licence · source' },
  { name: 'imageSourceUrl', label: 'Image source page', type: 'url', maxLength: 1000 },
  { name: 'sortOrder', label: 'Sort order', type: 'number', step: '1', hint: 'Lower numbers show first.' },
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
  { name: 'isFeatured', label: 'Show on the homepage', type: 'checkbox' },
];

const busOperatorFields = [
  { name: 'name', label: 'Operator name', type: 'text', required: true, maxLength: 150, wide: true },
  { name: 'phone', label: 'Phone', type: 'text', maxLength: 30 },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'logoUrl', label: 'Logo URL', type: 'url', wide: true },
  { name: 'luggagePolicy', label: 'Luggage policy', type: 'textarea', maxLength: 500, wide: true, placeholder: 'e.g. One bag up to 20 kg in the hold and one small bag on board.' },
  { name: 'cancellationPolicy', label: 'Cancellation policy', type: 'textarea', maxLength: 1000, wide: true, hint: 'Shown to travellers before they pay. Use the operator’s own terms.' },
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
];

const busFields = [
  { name: 'operatorId', label: 'Operator', type: 'select', lookup: 'operators', numeric: true, required: true, filter: isActive, optionLabel: (row) => row.name },
  { name: 'busNumber', label: 'Vehicle number', type: 'text', required: true, maxLength: 30, placeholder: 'Ba 2 Kha 1234' },
  { name: 'vehicleCategory', label: 'Category', type: 'select', required: true, options: [{ value: 'bus', label: 'Bus' }, { value: 'jeep', label: 'Jeep' }] },
  { name: 'busType', label: 'Type', type: 'text', required: true, maxLength: 60, placeholder: 'Deluxe AC, Tourist, Sofa seater…' },
  { name: 'seatRows', label: 'Seat rows', type: 'number', required: true, min: 1, max: 30, step: '1' },
  { name: 'seatsLeft', label: 'Seats left of the aisle', type: 'number', required: true, min: 0, max: 3, step: '1' },
  { name: 'seatsRight', label: 'Seats right of the aisle', type: 'number', required: true, min: 0, max: 3, step: '1' },
  { name: 'backRowSeats', label: 'Back-row seats', type: 'number', min: 0, max: 6, step: '1', hint: 'A full-width last row; 0 if there is none.' },
  { name: 'amenities', label: 'Amenities', type: 'text', maxLength: 500, wide: true, placeholder: 'AC, Wi-Fi, Charging points', hint: 'Separate with commas.' },
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
];

const busRouteFields = [
  { name: 'originCity', label: 'From city', type: 'text', required: true, maxLength: 100, placeholder: 'Kathmandu' },
  { name: 'destinationCity', label: 'To city', type: 'text', required: true, maxLength: 100, placeholder: 'Pokhara' },
  { name: 'boardingPoint', label: 'Departure bus park', type: 'text', maxLength: 180, placeholder: 'Gongabu Bus Park' },
  { name: 'droppingPoint', label: 'Arrival bus park', type: 'text', maxLength: 180, placeholder: 'Prithvi Chowk' },
  { name: 'distanceKm', label: 'Distance (km)', type: 'number', min: 0, step: 'any' },
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
];

const routeLabel = (row) => `${row.originCity} → ${row.destinationCity}`;

const busStopFields = [
  { name: 'routeId', label: 'Route', type: 'select', lookup: 'routes', numeric: true, required: true, optionLabel: routeLabel, wide: true },
  { name: 'stopOrder', label: 'Order on the route', type: 'number', required: true, min: 1, max: 200, step: '1', hint: '1 is the first stop after the departure bus park.' },
  { name: 'stopName', label: 'Stop name', type: 'text', required: true, maxLength: 180, placeholder: 'Kalanki' },
  { name: 'stopType', label: 'Use', type: 'select', required: true, options: STOP_TYPES },
  { name: 'minutesFromDeparture', label: 'Minutes after departure', type: 'number', min: 0, max: 4320, step: '1' },
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
];

const busScheduleFields = [
  { name: 'routeId', label: 'Route', type: 'select', lookup: 'routes', numeric: true, required: true, filter: isActive, optionLabel: routeLabel },
  { name: 'busId', label: 'Vehicle', type: 'select', lookup: 'buses', numeric: true, required: true, filter: isActive, optionLabel: (row) => `${row.operator} · ${row.busNumber} (${row.totalSeats} seats)` },
  { name: 'departureAt', label: 'First departure (Nepal time)', type: 'datetime-local', required: true, hint: 'Set the first date and the daily departure time.' },
  { name: 'arrivalAt', label: 'Arrival (Nepal time)', type: 'datetime-local', required: true },
  { name: 'operatingDays', label: 'Repeats on', type: 'days', hint: 'Leave empty to run daily from the first departure date. Select days to run only on those weekdays.' },
  { name: 'effectiveUntil', label: 'Run until (optional)', type: 'date', clearable: true, hint: 'Leave empty to keep the recurring service available indefinitely.' },
  { name: 'fare', label: 'Fare per seat', type: 'number', required: true, min: 0, step: '1' },
  { name: 'currency', label: 'Currency', type: 'text', maxLength: 3, placeholder: 'NPR' },
  { name: 'reservedSeats', label: 'Seats held back', type: 'text', wide: true, placeholder: '1A, 1B', hint: 'Seats the operator keeps off sale. Travellers see them as reserved.' },
  { name: 'scheduleStatus', label: 'Status', type: 'select', editOnly: true, options: options('scheduled', 'cancelled', 'completed') },
];

/** Bus and hotel bookings: confirm, complete, or record cash. */
const bookingFields = [
  { name: 'status', label: 'Booking status', type: 'select', required: true, options: options('PENDING', 'CONFIRMED', 'COMPLETED') },
  { name: 'paymentStatus', label: 'Payment status', type: 'select', placeholder: 'Keep as it is', options: options('PENDING', 'PAID'), hint: 'Online payments are recorded automatically. Choose PAID only for cash received.' },
];

const catalogResource = ({ entity, title, description, columns, fields, defaults, noun, statusKey = 'status', statusOptions = options('active', 'inactive'), lookups, removeWhen = isActive, remove }) => ({
  title,
  description,
  path: catalog(entity),
  lookups,
  columns,
  statusFilter: { key: statusKey, options: statusOptions },
  create: { label: `Add ${noun}`, title: `New ${noun}`, success: `${noun[0].toUpperCase()}${noun.slice(1)} created successfully.`, fields, defaults },
  actions: [{ key: 'edit', label: 'Edit', title: `Edit ${noun}`, fields, method: 'PUT', path: (row) => `${catalog(entity)}/${row.id}`, success: 'Saved' }],
  remove: {
    label: 'Deactivate',
    title: `Deactivate this ${noun}?`,
    message: () => 'It is hidden from travellers. Existing bookings are kept.',
    path: (row) => `${catalog(entity)}/${row.id}`,
    success: 'Deactivated',
    when: removeWhen,
    ...remove,
  },
});

export const RESOURCES = {
  flights: {
    title: 'Flight schedules',
    description: 'Published timetables: route, local times, start/end dates and operating days. Empty operating days means Daily. Seat allocations and availability are per travel date. A schedule is not a price; add fares under Fares. Times are local to each airport.',
    path: 'admin/flights',
    lookups: { airlines: 'admin/airlines', airports: 'admin/airports' },
    columns: [
      { key: 'flightNumber', label: 'Flight' },
      { key: 'airline', label: 'Airline' },
      { key: 'fromAirport', label: 'Departure airport', render: (row) => `${row.fromCode} · ${row.fromAirport || row.fromCity}` },
      { key: 'toAirport', label: 'Arrival airport', render: (row) => `${row.toCode} · ${row.toAirport || row.toCity}` },
      { key: 'route', label: 'Route', render: (row) => `${row.fromCode} → ${row.toCode}` },
      { key: 'scope', label: 'Type', type: 'badge' },
      { key: 'departureAt', label: 'Schedule starts / departs', type: 'datetime' },
      { key: 'arrivalAt', label: 'Arrival', type: 'datetime' },
      { key: 'operatingDays', label: 'Operating days', render: (row) => row.operatingDays?.length === 7 ? 'Daily' : (row.operatingDays || []).join(', ') || 'Daily' },
      { key: 'effectiveUntil', label: 'Until', type: 'date', render: (row) => row.effectiveUntil || 'No expiry' },
      { key: 'price', label: 'Fare', type: 'money' },
      { key: 'fareStatus', label: 'Selected fare status', type: 'badge', render: (row) => row.fareStatus || 'No fare' },
      { key: 'publishedFares', label: 'Bookable fares' },
      { key: 'seatCapacity', label: 'Seat limit / date', render: (row) => row.seatCapacity == null ? 'Not configured' : row.seatCapacity },
      { key: 'scheduleStatus', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'scheduleStatus', options: options('scheduled', 'cancelled', 'completed') },
    create: { label: 'Add schedule', title: 'New flight schedule', success: 'Schedule created successfully.', fields: flightFields, defaults: { scheduleStatus: 'scheduled' } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit flight schedule', fields: flightFields, method: 'PUT', path: (row) => `admin/flights/${row.id}`, success: 'Flight saved' }],
    remove: { label: 'Cancel', title: 'Cancel this flight?', message: (row) => `${row.flightNumber} will be marked cancelled and leave search results. Existing bookings are kept.`, path: (row) => `admin/flights/${row.id}`, success: 'Flight cancelled', when: (row) => row.scheduleStatus !== 'cancelled' },
  },

  fares: {
    title: 'Fares',
    description: 'Prices per cabin. Published fares are bookable; unverified fares appear in search only as estimates; expired fares are hidden. Never publish a price you have not checked with its source.',
    path: 'admin/fares',
    lookups: { flights: 'admin/flights' },
    columns: [
      { key: 'flightNumber', label: 'Flight', render: (row) => `${row.flightNumber} · ${row.fromCode} → ${row.toCode}` },
      { key: 'cabinClass', label: 'Cabin', render: (row) => CABINS.find((cabin) => cabin.value === row.cabinClass)?.label || row.cabinClass },
      { key: 'fareType', label: 'Fare' },
      { key: 'amount', label: 'Adult fare', type: 'money' },
      { key: 'fareStatus', label: 'Status', type: 'badge' },
      { key: 'fareSource', label: 'Source' },
      { key: 'validUntil', label: 'Valid until', type: 'datetime' },
    ],
    statusFilter: { key: 'fareStatus', options: options('published', 'unverified', 'expired') },
    create: { label: 'Add fare', title: 'New fare', success: 'Fare created successfully.', fields: fareFields, defaults: { currency: 'NPR', cabinClass: 'economy', fareStatus: 'unverified', refundable: false } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit fare', fields: fareFields, method: 'PUT', path: (row) => `admin/fares/${row.id}`, success: 'Fare saved' }],
    remove: { label: 'Expire', title: 'Expire this fare?', message: () => 'The fare stops appearing in search and can no longer be booked.', path: (row) => `admin/fares/${row.id}`, success: 'Fare expired', when: (row) => row.fareStatus !== 'expired' },
  },

  airlines: {
    title: 'Airlines',
    description: 'Airlines with scheduled flights are deactivated instead of deleted, so history stays intact.',
    path: 'admin/airlines',
    columns: [
      { key: 'name', label: 'Airline' },
      { key: 'code', label: 'IATA' },
      { key: 'icaoCode', label: 'ICAO' },
      { key: 'country', label: 'Country' },
      { key: 'active', label: 'Status', render: (row) => (active(row) ? 'active' : 'inactive'), type: 'badge' },
    ],
    create: {
      label: 'Add airline', title: 'New airline', success: 'Airline created successfully.', defaults: { active: true },
      fields: [
        { name: 'name', label: 'Airline name', type: 'text', required: true, wide: true },
        { name: 'code', label: 'IATA code', type: 'text', required: true, maxLength: 2 },
        { name: 'icaoCode', label: 'ICAO code', type: 'text', maxLength: 3 },
        { name: 'country', label: 'Country', type: 'text' },
        { name: 'logoUrl', label: 'Logo', type: 'text', maxLength: 500, wide: true, placeholder: '/images/airlines/u4.png', hint: 'An https:// address or a file under /images/. Use only a logo you have permission to use; search shows the airline code without one.' },
        { name: 'active', label: 'Active', type: 'checkbox' },
      ],
    },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit airline', method: 'PUT', path: (row) => `admin/airlines/${row.id}`, success: 'Airline saved', useCreateFields: true }],
    remove: { label: 'Remove', title: 'Remove this airline?', message: (row) => `${row.name} is deleted, or deactivated if it already has scheduled flights.`, path: (row) => `admin/airlines/${row.id}`, success: 'Airline removed' },
  },

  airports: {
    title: 'Airports',
    description: 'Airports used by flight schedules are deactivated instead of deleted.',
    path: 'admin/airports',
    columns: [
      { key: 'city', label: 'City' },
      { key: 'name', label: 'Airport' },
      { key: 'code', label: 'IATA' },
      { key: 'icaoCode', label: 'ICAO' },
      { key: 'countryCode', label: 'Country' },
      { key: 'active', label: 'Status', render: (row) => (active(row) ? 'active' : 'inactive'), type: 'badge' },
    ],
    create: {
      label: 'Add airport', title: 'New airport', success: 'Airport created successfully.', defaults: { active: true, countryCode: 'NP', timezone: 'Asia/Kathmandu' },
      fields: [
        { name: 'name', label: 'Airport name', type: 'text', required: true, wide: true },
        { name: 'code', label: 'IATA code', type: 'text', required: true, maxLength: 3 },
        { name: 'icaoCode', label: 'ICAO code', type: 'text', maxLength: 4 },
        { name: 'city', label: 'City', type: 'text', required: true },
        { name: 'countryCode', label: 'Country code', type: 'text', required: true, maxLength: 2 },
        { name: 'timezone', label: 'Time zone', type: 'text', placeholder: 'Asia/Kathmandu' },
        { name: 'active', label: 'Active', type: 'checkbox' },
      ],
    },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit airport', method: 'PUT', path: (row) => `admin/airports/${row.id}`, success: 'Airport saved', useCreateFields: true }],
    remove: { label: 'Remove', title: 'Remove this airport?', message: (row) => `${row.name} is deleted, or deactivated if flights use it.`, path: (row) => `admin/airports/${row.id}`, success: 'Airport removed' },
  },

  bookings: {
    title: 'Flight bookings',
    description: 'Demo bookings made on the website. Status changes follow the allowed transitions enforced by the API.',
    path: 'admin/bookings',
    columns: [
      { key: 'reference', label: 'Reference', mono: true },
      { key: 'route', label: 'Flight', render: (row) => `${row.flightNumber || '—'} · ${row.fromCode || '?'} → ${row.toCode || '?'}` },
      { key: 'travelDate', label: 'Travel date', type: 'date' },
      { key: 'passengers', label: 'Passengers' },
      { key: 'totalAmount', label: 'Total', type: 'money' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'paymentStatus', label: 'Payment', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: STATUS_BOOKING },
    actions: [{
      key: 'status', label: 'Change status', title: 'Change booking status', method: 'PUT', path: (row) => `admin/bookings/${row.id}/status`, success: 'Booking updated',
      when: (row) => row.status === 'CONFIRMED',
      fields: [{ name: 'status', label: 'New status', type: 'select', required: true, options: options('COMPLETED'), fromRow: () => 'COMPLETED' }],
    }, cancelAction((row) => `admin/bookings/${row.id}/cancel`, (row) => ['PENDING_PAYMENT', 'CONFIRMED'].includes(row.status))],
  },

  payments: {
    title: 'Payments',
    description: 'Payments and refunds for flights, hotels, taxis and buses. They are simulated or use the eSewa/Khalti sandbox; no real money moves through Tripzo.',
    path: 'admin/transactions',
    columns: [
      { key: 'transactionReference', label: 'Transaction', mono: true },
      { key: 'bookingReference', label: 'Booking', mono: true },
      { key: 'bookingType', label: 'Service' },
      { key: 'transactionType', label: 'Type' },
      { key: 'amount', label: 'Amount', type: 'money' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'provider', label: 'Provider' },
      { key: 'createdAt', label: 'Recorded', type: 'datetime' },
    ],
  },

  'hotel-reservations': {
    title: 'Hotel reservations',
    description: 'Cash reservations made through the website.',
    path: 'admin/hotel-reservations',
    columns: [
      { key: 'bookingReference', label: 'Reference', mono: true },
      { key: 'hotelName', label: 'Hotel' },
      { key: 'roomName', label: 'Room' },
      { key: 'guestName', label: 'Guest' },
      { key: 'checkIn', label: 'Check-in', type: 'date' },
      { key: 'checkOut', label: 'Check-out', type: 'date' },
      { key: 'totalAmount', label: 'Total', type: 'money' },
      { key: 'paymentStatus', label: 'Payment', type: 'badge' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: STATUS_HOTEL },
    actions: [{
      key: 'update', label: 'Update', title: 'Update hotel reservation', fields: bookingFields, method: 'PUT', path: (row) => `admin/hotel-reservations/${row.id}`, success: 'Reservation updated',
      when: (row) => row.status !== 'CANCELLED',
    }, cancelAction((row) => `admin/cancellations/hotel/${row.id}`, (row) => ['PENDING', 'CONFIRMED'].includes(row.status))],
  },

  refunds: {
    title: 'Refunds',
    description: 'Refund requests from cancelled, paid bookings. Refunds are simulated: approving one updates the records and tells the customer, but no real money moves.',
    path: 'admin/refunds',
    columns: [
      { key: 'refundReference', label: 'Refund', mono: true },
      { key: 'bookingReference', label: 'Booking', mono: true },
      { key: 'customerName', label: 'Customer' },
      { key: 'paidAmount', label: 'Paid', type: 'money' },
      { key: 'refundAmount', label: 'Refund', type: 'money' },
      { key: 'reason', label: 'Reason', render: (row) => (row.reason?.length > 60 ? `${row.reason.slice(0, 60)}…` : row.reason) },
      { key: 'createdAt', label: 'Requested', type: 'datetime' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: options('pending', 'approved', 'rejected') },
    actions: [{
      key: 'decide', label: 'Review', title: 'Review this refund', method: 'PUT', path: (row) => `admin/refunds/${row.id}`, success: 'Refund decision saved', when: (row) => row.status === 'pending',
      fields: [
        { name: 'decision', label: 'Decision', type: 'select', required: true, wide: true, options: [{ value: 'approve', label: 'Approve' }, { value: 'reject', label: 'Reject' }] },
        { name: 'note', label: 'Note', type: 'textarea', maxLength: 500, hint: 'Required when you reject; the customer sees it.' },
      ],
    }],
  },

  hotels: {
    title: 'Hotels',
    description: 'Hotels shown to guests. Open “Rooms & content” to manage rooms, photos, facilities and nearby places.',
    path: 'admin/hotels',
    columns: [
      { key: 'name', label: 'Hotel' },
      { key: 'city', label: 'City' },
      { key: 'starRating', label: 'Stars' },
      { key: 'rating', label: 'Guest rating' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: options('active', 'inactive') },
    create: { label: 'Add hotel', title: 'New hotel', success: 'Hotel created successfully.', fields: hotelFields, defaults: { country: 'Nepal', countryCode: 'NP', status: true } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit hotel', fields: hotelFields, method: 'PUT', path: (row) => `admin/hotels/${row.id}`, success: 'Hotel saved' }],
    links: [{ label: 'Rooms & content', href: (row) => `/admin/hotels/${row.id}` }],
    remove: { label: 'Deactivate', title: 'Deactivate this hotel?', message: (row) => `${row.name} is hidden from guests. Existing reservations are kept.`, path: (row) => `admin/hotels/${row.id}`, success: 'Hotel deactivated', when: (row) => row.status === 'active' },
  },

  'taxi-routes': {
    title: 'Taxi routes',
    description: 'Fixed-fare routes guests can book.',
    path: 'admin/taxi/routes',
    columns: [
      { key: 'route', label: 'Route', render: (row) => `${row.pickupLocation} → ${row.destination}` },
      { key: 'vehicleType', label: 'Vehicle' },
      { key: 'fare', label: 'Fare', type: 'money' },
      { key: 'estimatedMinutes', label: 'Minutes' },
      { key: 'maxPassengers', label: 'Seats' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: options('active', 'inactive') },
    create: { label: 'Add route', title: 'New taxi route', success: 'Taxi route created successfully.', fields: taxiRouteFields, defaults: { currency: 'NPR', estimatedMinutes: 30, maxPassengers: 4, vehicleType: 'Standard Taxi' } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit taxi route', fields: taxiRouteFields, method: 'PUT', path: (row) => `admin/taxi/routes/${row.id}`, success: 'Route saved' }],
    remove: { label: 'Deactivate', title: 'Deactivate this route?', message: () => 'The route is hidden from guests. Existing bookings are kept.', path: (row) => `admin/taxi/routes/${row.id}`, success: 'Route deactivated', when: (row) => row.status === 'active' },
  },

  'taxi-vehicles': {
    title: 'Vehicle types',
    description: 'The vehicles customers choose from when they book a taxi route. At least one active type is needed before taxis can be booked.',
    path: catalog('taxi-vehicles'),
    columns: [
      { key: 'name', label: 'Vehicle' },
      { key: 'passengerCapacity', label: 'Passengers' },
      { key: 'luggageCapacity', label: 'Bags' },
      { key: 'baseFare', label: 'Extra charge', type: 'money' },
      { key: 'perKmRate', label: 'Per km', type: 'money' },
      { key: 'perMinuteRate', label: 'Per minute', type: 'money' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: options('active', 'inactive') },
    create: { label: 'Add vehicle type', title: 'New vehicle type', success: 'Vehicle type created successfully.', fields: taxiVehicleFields, defaults: { currency: 'NPR', baseFare: 0, perKmRate: 0, perMinuteRate: 0, luggageCapacity: 0, sortOrder: 0, status: 'active' } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit vehicle type', fields: taxiVehicleFields, method: 'PUT', path: (row) => `${catalog('taxi-vehicles')}/${row.id}`, success: 'Vehicle type saved' }],
    remove: { label: 'Delete', title: 'Delete this vehicle type?', message: (row) => `${row.name} is deleted, or only hidden from customers if bookings or drivers already use it.`, path: (row) => `${catalog('taxi-vehicles')}/${row.id}`, success: 'Vehicle type removed' },
  },

  'taxi-bookings': {
    title: 'Taxi bookings',
    description: 'Rides booked on the website. Approved drivers accept and update rides themselves; you can cancel a ride that hasn’t ended.',
    path: 'admin/taxi/bookings',
    columns: [
      { key: 'bookingReference', label: 'Reference', mono: true },
      { key: 'route', label: 'Route', render: (row) => `${row.pickupLocation} → ${row.destination}` },
      { key: 'pickup', label: 'Pickup', render: (row) => `${formatDate(row.pickupDate)} ${String(row.pickupTime || '').slice(0, 5)}` },
      { key: 'customerName', label: 'Customer' },
      { key: 'customerPhone', label: 'Phone' },
      { key: 'fare', label: 'Fare', type: 'money' },
      { key: 'driverName', label: 'Driver' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: STATUS_TAXI },
    actions: [{ key: 'cancel', label: 'Cancel ride', title: 'Cancel this ride', fields: [REASON_FIELD], method: 'POST', path: (row) => `admin/dispatch/${row.id}/cancel`, success: 'Ride cancelled', when: (row) => !['COMPLETED', 'CANCELLED'].includes(row.status) }],
  },

  destinations: catalogResource({
    entity: 'destinations',
    noun: 'destination',
    title: 'Destinations',
    description: 'Places featured on the homepage. Hotels, buses and flights are offered for a destination only when matching active inventory exists.',
    fields: destinationFields,
    defaults: { isFeatured: true, sortOrder: 0 },
    columns: [
      { key: 'name', label: 'Destination' },
      { key: 'region', label: 'Region' },
      { key: 'links', label: 'Linked to', render: (row) => [row.airportCode, row.hotelCity && `hotels: ${row.hotelCity}`, row.busCity && `buses: ${row.busCity}`].filter(Boolean).join(' · ') || '—' },
      { key: 'isFeatured', label: 'Homepage', render: (row) => (row.isFeatured ? 'Shown' : 'Hidden') },
      { key: 'sortOrder', label: 'Order' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
  }),

  'bus-operators': catalogResource({
    entity: 'bus-operators',
    noun: 'operator',
    title: 'Bus operators',
    description: 'Companies that run the buses and jeeps. Their luggage and cancellation policies are shown to travellers.',
    fields: busOperatorFields,
    columns: [
      { key: 'name', label: 'Operator' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
  }),

  buses: catalogResource({
    entity: 'buses',
    noun: 'vehicle',
    title: 'Buses & jeeps',
    description: 'Each vehicle’s seat plan: rows of seats either side of the aisle, plus an optional full-width back row.',
    fields: busFields,
    lookups: { operators: catalog('bus-operators') },
    defaults: { vehicleCategory: 'bus', seatsLeft: 2, seatsRight: 2, backRowSeats: 0 },
    columns: [
      { key: 'operator', label: 'Operator' },
      { key: 'busNumber', label: 'Number' },
      { key: 'vehicleCategory', label: 'Category' },
      { key: 'busType', label: 'Type' },
      { key: 'totalSeats', label: 'Seats' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
  }),

  'bus-routes': catalogResource({
    entity: 'bus-routes',
    noun: 'route',
    title: 'Bus routes',
    description: 'City pairs with their departure and arrival bus parks. Add the stops in between under “Route stops”.',
    fields: busRouteFields,
    columns: [
      { key: 'route', label: 'Route', render: routeLabel },
      { key: 'boardingPoint', label: 'Departs from' },
      { key: 'droppingPoint', label: 'Arrives at' },
      { key: 'distanceKm', label: 'km' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
  }),

  'bus-stops': catalogResource({
    entity: 'bus-stops',
    noun: 'stop',
    title: 'Route stops',
    description: 'Stops along each route, in order. Pickup stops become boarding choices and drop-off stops become dropping choices.',
    fields: busStopFields,
    lookups: { routes: catalog('bus-routes') },
    defaults: { stopType: 'both' },
    columns: [
      { key: 'route', label: 'Route' },
      { key: 'stopOrder', label: '#' },
      { key: 'stopName', label: 'Stop' },
      { key: 'stopType', label: 'Use', render: (row) => STOP_TYPES.find((type) => type.value === row.stopType)?.label || row.stopType },
      { key: 'minutesFromDeparture', label: 'Minutes in' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
  }),

  'bus-schedules': catalogResource({
    entity: 'bus-schedules',
    noun: 'departure',
    title: 'Bus departures',
    description: 'Recurring bus and jeep services. New departures run daily by default; choose weekdays or an end date when needed.',
    fields: busScheduleFields,
    lookups: { routes: catalog('bus-routes'), buses: catalog('buses') },
    defaults: { currency: 'NPR', operatingDays: DAYS },
    statusKey: 'scheduleStatus',
    statusOptions: options('scheduled', 'cancelled', 'completed'),
    removeWhen: (row) => row.scheduleStatus === 'scheduled',
    remove: {
      label: 'Cancel departure',
      title: 'Cancel this departure?',
      message: (row) => `It leaves search results.${Number(row.seatsSold) ? ` ${row.seatsSold} booked seat(s) are cancelled,` : ' Any bookings are cancelled,'} paid ones get a full refund request, and passengers are told.`,
      success: 'Departure cancelled',
    },
    columns: [
      { key: 'route', label: 'Route' },
      { key: 'bus', label: 'Vehicle' },
      { key: 'departureAt', label: 'Departs', type: 'datetime' },
      { key: 'operatingDays', label: 'Repeats', render: (row) => row.operatingDays?.length === 7 ? 'Daily' : (row.operatingDays || []).join(', ') || 'Daily' },
      { key: 'fare', label: 'Fare', type: 'money' },
      { key: 'seatsSold', label: 'Sold' },
      { key: 'scheduleStatus', label: 'Status', type: 'badge' },
    ],
  }),

  'bus-bookings': {
    title: 'Bus bookings',
    description: 'Seat bookings made on the website. Unpaid bookings release their seats after 30 minutes.',
    path: 'admin/bus-bookings',
    filters: [
      { key: 'departureDate', label: 'Travel date', type: 'date' },
      { key: 'route', label: 'Route', type: 'select' },
    ],
    columns: [
      { key: 'bookingReference', label: 'Reference', mono: true },
      { key: 'route', label: 'Route' },
      { key: 'departureAt', label: 'Departs', type: 'datetime' },
      { key: 'contactName', label: 'Contact' },
      { key: 'passengers', label: 'Passengers & seats' },
      { key: 'seatNumbers', label: 'Seats' },
      { key: 'totalAmount', label: 'Total', type: 'money' },
      { key: 'paymentStatus', label: 'Payment', type: 'badge' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'status', options: options('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED') },
    actions: [{
      key: 'update', label: 'Update', title: 'Update bus booking', fields: bookingFields, method: 'PUT', path: (row) => `admin/bus-bookings/${row.id}`, success: 'Bus booking updated',
      when: (row) => row.status !== 'CANCELLED',
    }, cancelAction((row) => `admin/cancellations/bus/${row.id}`, (row) => ['PENDING', 'CONFIRMED'].includes(row.status))],
  },

  users: {
    title: 'Users',
    description: 'Customers and administrators. You can’t suspend or demote the last active administrator.',
    path: 'admin/users',
    columns: [
      { key: 'fullName', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role', type: 'badge' },
      { key: 'accountStatus', label: 'Status', type: 'badge' },
      { key: 'createdAt', label: 'Joined', type: 'datetime' },
    ],
    statusFilter: { key: 'accountStatus', options: options('active', 'suspended') },
    actions: [
      { key: 'edit', label: 'Edit', title: 'Edit user', method: 'PUT', path: (row) => `admin/users/${row.id}`, success: 'User saved', fields: [
        { name: 'fullName', label: 'Full name', type: 'text', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
      ] },
      { key: 'status', label: 'Status', title: 'Change account status', method: 'PUT', path: (row) => `admin/users/${row.id}/status`, success: 'Status updated', fields: [
        { name: 'status', label: 'Account status', type: 'select', required: true, options: options('active', 'suspended'), fromRow: (row) => row.accountStatus },
      ] },
      { key: 'role', label: 'Role', title: 'Change role', method: 'PUT', path: (row) => `admin/users/${row.id}/role`, success: 'Role updated', fields: [
        { name: 'role', label: 'Role', type: 'select', required: true, options: options('customer', 'admin') },
      ] },
    ],
  },

  testimonials: {
    title: 'Testimonials',
    description: 'Traveller quotes shown on the home, hotel and taxi pages. Only published quotes are public.',
    path: 'admin/testimonials',
    columns: [
      { key: 'authorName', label: 'Name' },
      { key: 'authorLocation', label: 'Location' },
      { key: 'service', label: 'Shown with' },
      { key: 'rating', label: 'Rating', render: (row) => `${row.rating} / 5` },
      { key: 'quote', label: 'Quote', render: (row) => (row.quote.length > 70 ? `${row.quote.slice(0, 70)}…` : row.quote) },
      { key: 'published', label: 'Status', render: (row) => (row.published ? 'published' : 'hidden'), type: 'badge' },
    ],
    create: {
      label: 'Add testimonial', title: 'New testimonial', success: 'Testimonial created successfully.', defaults: { rating: '5', service: 'general', sortOrder: 0, published: true },
      fields: [
        { name: 'authorName', label: 'Traveller name', type: 'text', required: true, maxLength: 120 },
        { name: 'authorLocation', label: 'Location', type: 'text', maxLength: 120, placeholder: 'Kathmandu' },
        { name: 'quote', label: 'Quote', type: 'textarea', required: true, maxLength: 600, hint: 'Use the traveller’s own words, with their permission.' },
        { name: 'rating', label: 'Rating', type: 'select', numeric: true, required: true, options: [5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} / 5` })) },
        { name: 'service', label: 'Show with', type: 'select', required: true, options: [{ value: 'general', label: 'All pages' }, { value: 'flight', label: 'Flights' }, { value: 'hotel', label: 'Hotels' }, { value: 'taxi', label: 'Taxi' }] },
        { name: 'avatarUrl', label: 'Photo URL', type: 'url', wide: true },
        { name: 'sortOrder', label: 'Sort order', type: 'number', step: '1', hint: 'Lower numbers show first.' },
        { name: 'published', label: 'Published', type: 'checkbox', fromRow: (row) => Boolean(row.published) },
      ],
    },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit testimonial', method: 'PUT', path: (row) => `admin/testimonials/${row.id}`, success: 'Testimonial saved', useCreateFields: true }],
    remove: { label: 'Delete', title: 'Delete this testimonial?', message: (row) => `The quote from ${row.authorName} is removed from the site.`, path: (row) => `admin/testimonials/${row.id}`, success: 'Testimonial deleted' },
  },

  'newsletter-subscribers': {
    title: 'Newsletter subscribers',
    description: 'Email addresses entered in the “Let’s keep in touch” forms. Tripzo does not send email itself.',
    path: 'admin/newsletter-subscribers',
    columns: [
      { key: 'email', label: 'Email' },
      { key: 'source', label: 'Signed up on' },
      { key: 'createdAt', label: 'Date', type: 'datetime' },
    ],
    remove: { label: 'Remove', title: 'Remove this subscriber?', message: (row) => `${row.email} is deleted from the list.`, path: (row) => `admin/newsletter-subscribers/${row.id}`, success: 'Subscriber removed' },
  },

  'audit-logs': {
    title: 'Audit log',
    description: 'The latest 500 administrator actions.',
    path: 'admin/audit-logs',
    columns: [
      { key: 'createdAt', label: 'When', type: 'datetime' },
      { key: 'adminName', label: 'Admin' },
      { key: 'action', label: 'Action' },
      { key: 'entityType', label: 'Record' },
      { key: 'description', label: 'Details' },
    ],
  },
};

const ROOM_FIELDS = [
  { name: 'roomName', label: 'Room name', type: 'text', required: true, fromRow: (row) => row.room_name },
  { name: 'roomType', label: 'Room type', type: 'text', required: true, placeholder: 'Deluxe', fromRow: (row) => row.room_type },
  { name: 'description', label: 'Description', type: 'textarea', wide: true },
  { name: 'capacity', label: 'Sleeps', type: 'number', required: true, min: 1, max: 20, step: '1' },
  { name: 'bedType', label: 'Bed type', type: 'text', fromRow: (row) => row.bed_type },
  { name: 'pricePerNight', label: 'Price per night', type: 'number', required: true, min: 0, step: '1', fromRow: (row) => row.price_per_night },
  { name: 'currency', label: 'Currency', type: 'text', maxLength: 3, placeholder: 'NPR' },
  { name: 'totalRooms', label: 'Rooms in inventory', type: 'number', required: true, min: 0, step: '1', fromRow: (row) => row.total_rooms },
  { name: 'availableRooms', label: 'Rooms currently available', type: 'number', required: true, min: 0, step: '1', fromRow: (row) => row.available_rooms },
  { name: 'status', label: 'Bookable', type: 'checkbox', fromRow: (row) => row.status === 'active' },
];

export function roomsResource(hotelId) {
  const base = `admin/hotels/${hotelId}/rooms`;
  return {
    title: 'Rooms',
    description: 'Availability for specific dates is calculated from reservations; “currently available” is a manual figure.',
    path: base,
    columns: [
      { key: 'room_name', label: 'Room' },
      { key: 'room_type', label: 'Type' },
      { key: 'capacity', label: 'Sleeps' },
      { key: 'price_per_night', label: 'Per night', type: 'money' },
      { key: 'total_rooms', label: 'Inventory' },
      { key: 'status', label: 'Status', type: 'badge' },
    ],
    create: { label: 'Add room', title: 'New room', success: 'Room created successfully.', fields: ROOM_FIELDS, defaults: { currency: 'NPR', capacity: 2, totalRooms: 1, availableRooms: 1, status: true } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit room', fields: ROOM_FIELDS, method: 'PUT', path: (row) => `${base}/${row.id}`, success: 'Room saved' }],
    remove: { label: 'Deactivate', title: 'Deactivate this room?', message: (row) => `${row.room_name} stops appearing for guests. Existing reservations are kept.`, path: (row) => `${base}/${row.id}`, success: 'Room deactivated', when: (row) => row.status === 'active' },
  };
}

export const ADMIN_NAV = [
  { group: 'Overview', items: [{ href: '/admin', label: 'Dashboard' }] },
  { group: 'Flights', items: [
    { href: '/admin/flights', label: 'Schedules' },
    { href: '/admin/fares', label: 'Fares' },
    { href: '/admin/airlines', label: 'Airlines' },
    { href: '/admin/airports', label: 'Airports' },
  ] },
  { group: 'Bookings', items: [
    { href: '/admin/bookings', label: 'Flight bookings' },
    { href: '/admin/payments', label: 'Payments' },
    { href: '/admin/refunds', label: 'Refunds' },
    { href: '/admin/hotel-reservations', label: 'Hotel reservations' },
    { href: '/admin/taxi-bookings', label: 'Taxi bookings' },
    { href: '/admin/taxi-operations', label: 'Taxi drivers & dispatch' },
    { href: '/admin/bus-bookings', label: 'Bus bookings' },
  ] },
  { group: 'Buses', items: [
    { href: '/admin/bus-schedules', label: 'Departures' },
    { href: '/admin/bus-routes', label: 'Routes' },
    { href: '/admin/bus-stops', label: 'Route stops' },
    { href: '/admin/buses', label: 'Buses & jeeps' },
    { href: '/admin/bus-operators', label: 'Operators' },
  ] },
  { group: 'Inventory', items: [
    { href: '/admin/hotels', label: 'Hotels' },
    { href: '/admin/taxi-routes', label: 'Taxi routes' },
    { href: '/admin/taxi-vehicles', label: 'Vehicle types' },
  ] },
  { group: 'Site content', items: [
    { href: '/admin/destinations', label: 'Destinations' },
    { href: '/admin/testimonials', label: 'Testimonials' },
    { href: '/admin/banners', label: 'Banners' },
    { href: '/admin/newsletter-subscribers', label: 'Newsletter' },
  ] },
  { group: 'System', items: [
    { href: '/admin/users', label: 'Users' },
    { href: '/admin/audit-logs', label: 'Audit log' },
    { href: '/admin/settings', label: 'Settings' },
  ] },
];

