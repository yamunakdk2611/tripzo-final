import { formatDate } from '@/lib/format';
import { options } from '@/features/admin/utils/fields';

const active = (row) => row.active === 1 || row.active === true;

const STATUS_BOOKING = options('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'COMPLETED');
const STATUS_TAXI = options('PENDING', 'CONFIRMED', 'DRIVER_ASSIGNED', 'DRIVER_ARRIVING', 'ON_TRIP', 'COMPLETED', 'CANCELLED');
const STATUS_HOTEL = options('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

/* ---------- Flights ---------- */
const flightFields = [
  { name: 'flightNumber', label: 'Flight number', type: 'text', required: true, placeholder: 'YT-101', maxLength: 15 },
  { name: 'airlineId', label: 'Airline', type: 'select', lookup: 'airlines', numeric: true, required: true, filter: active, optionLabel: (row) => `${row.name} (${row.code})` },
  { name: 'departureAirportId', label: 'From airport', type: 'select', lookup: 'airports', numeric: true, required: true, filter: active, optionLabel: (row) => `${row.city} — ${row.name} (${row.code})` },
  { name: 'arrivalAirportId', label: 'To airport', type: 'select', lookup: 'airports', numeric: true, required: true, filter: active, optionLabel: (row) => `${row.city} — ${row.name} (${row.code})` },
  { name: 'departureAt', label: 'Departure', type: 'datetime-local', required: true },
  { name: 'arrivalAt', label: 'Arrival', type: 'datetime-local', required: true },
  { name: 'price', label: 'Base fare', type: 'number', required: true, min: 0, step: '1' },
  { name: 'currency', label: 'Currency', type: 'text', required: true, maxLength: 3, placeholder: 'NPR' },
  { name: 'fareType', label: 'Fare type', type: 'text', placeholder: 'base_fare' },
  { name: 'scheduleStatus', label: 'Schedule status', type: 'select', options: options('scheduled', 'cancelled', 'completed') },
  { name: 'operatingDays', label: 'Operating days', type: 'days', hint: 'Leave empty to operate only on the departure date’s weekday.', wide: true },
];

/* ---------- Fares ---------- */
const fareFields = [
  { name: 'flightId', label: 'Flight schedule', type: 'select', lookup: 'flights', numeric: true, required: true, createOnly: true, optionLabel: (row) => `${row.flightNumber} · ${row.fromCode} → ${row.toCode} · ${formatDate(String(row.departureAt).slice(0, 10))}` },
  { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, step: '1' },
  { name: 'currency', label: 'Currency', type: 'text', required: true, maxLength: 3, placeholder: 'NPR' },
  { name: 'fareType', label: 'Fare type', type: 'text', required: true, placeholder: 'base_fare' },
  { name: 'fareSource', label: 'Where this price came from', type: 'text', required: true, wide: true },
  { name: 'validFrom', label: 'Valid from', type: 'datetime-local' },
  { name: 'validUntil', label: 'Valid until', type: 'datetime-local' },
  { name: 'fareStatus', label: 'Fare status', type: 'select', editOnly: true, options: options('unverified', 'published', 'expired'), hint: 'Saving always resets the verification time.' },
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
  { name: 'imageUrl', label: 'Main image URL', type: 'url', wide: true },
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
  { name: 'status', label: 'Status', type: 'select', editOnly: true, options: options('active', 'inactive') },
];

const taxiBookingFields = [
  { name: 'status', label: 'Status', type: 'select', required: true, options: STATUS_TAXI },
  { name: 'driverName', label: 'Driver name', type: 'text' },
  { name: 'driverPhone', label: 'Driver phone', type: 'text' },
  { name: 'vehicleNumber', label: 'Vehicle number', type: 'text', hint: 'Driver name, phone and vehicle are required for “Driver assigned”.' },
];

export const RESOURCES = {
  flights: {
    title: 'Flight schedules',
    description: 'Each schedule is one dated flight with a base fare. Fares entered here start as unverified.',
    path: 'admin/flights',
    lookups: { airlines: 'admin/airlines', airports: 'admin/airports' },
    columns: [
      { key: 'flightNumber', label: 'Flight' },
      { key: 'airline', label: 'Airline' },
      { key: 'route', label: 'Route', render: (row) => `${row.fromCode} → ${row.toCode}` },
      { key: 'departureAt', label: 'Departs', type: 'datetime' },
      { key: 'price', label: 'Base fare', type: 'money' },
      { key: 'fareStatus', label: 'Fare', type: 'badge' },
      { key: 'scheduleStatus', label: 'Status', type: 'badge' },
    ],
    statusFilter: { key: 'scheduleStatus', options: options('scheduled', 'cancelled', 'completed') },
    create: { label: 'Add flight', title: 'New flight schedule', fields: flightFields, defaults: { currency: 'NPR', scheduleStatus: 'scheduled', fareType: 'base_fare' } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit flight schedule', fields: flightFields, method: 'PUT', path: (row) => `admin/flights/${row.id}`, success: 'Flight saved' }],
    remove: { label: 'Cancel', title: 'Cancel this flight?', message: (row) => `${row.flightNumber} will be marked cancelled and leave search results. Existing bookings are kept.`, path: (row) => `admin/flights/${row.id}`, success: 'Flight cancelled', when: (row) => row.scheduleStatus !== 'cancelled' },
  },

  fares: {
    title: 'Fares',
    description: 'Only published or unverified base fares appear in search. Every save marks the fare unverified until a source check.',
    path: 'admin/fares',
    lookups: { flights: 'admin/flights' },
    columns: [
      { key: 'flightNumber', label: 'Flight' },
      { key: 'amount', label: 'Amount', type: 'money' },
      { key: 'fareType', label: 'Type' },
      { key: 'fareStatus', label: 'Status', type: 'badge' },
      { key: 'fareSource', label: 'Source' },
      { key: 'validUntil', label: 'Valid until', type: 'datetime' },
    ],
    statusFilter: { key: 'fareStatus', options: options('published', 'unverified', 'expired') },
    create: { label: 'Add fare', title: 'New fare', fields: fareFields, defaults: { currency: 'NPR', fareType: 'base_fare' } },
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
      label: 'Add airline', title: 'New airline', defaults: { active: true },
      fields: [
        { name: 'name', label: 'Airline name', type: 'text', required: true, wide: true },
        { name: 'code', label: 'IATA code', type: 'text', required: true, maxLength: 2 },
        { name: 'icaoCode', label: 'ICAO code', type: 'text', maxLength: 3 },
        { name: 'country', label: 'Country', type: 'text' },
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
      label: 'Add airport', title: 'New airport', defaults: { active: true, countryCode: 'NP', timezone: 'Asia/Kathmandu' },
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
      when: (row) => !['CANCELLED', 'COMPLETED'].includes(row.status),
      fields: [{ name: 'status', label: 'New status', type: 'select', required: true, options: STATUS_BOOKING }],
    }],
  },

  payments: {
    title: 'Demo payments',
    description: 'Simulated payment records. No real money moves through Tripzo.',
    path: 'admin/payments',
    columns: [
      { key: 'transactionReference', label: 'Transaction', mono: true },
      { key: 'bookingReference', label: 'Booking', mono: true },
      { key: 'amount', label: 'Amount', type: 'money' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'provider', label: 'Provider' },
      { key: 'paidAt', label: 'Recorded', type: 'datetime' },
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
    create: { label: 'Add hotel', title: 'New hotel', fields: hotelFields, defaults: { country: 'Nepal', countryCode: 'NP', status: true } },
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
    create: { label: 'Add route', title: 'New taxi route', fields: taxiRouteFields, defaults: { currency: 'NPR', estimatedMinutes: 30, maxPassengers: 4, vehicleType: 'Standard Taxi' } },
    actions: [{ key: 'edit', label: 'Edit', title: 'Edit taxi route', fields: taxiRouteFields, method: 'PUT', path: (row) => `admin/taxi/routes/${row.id}`, success: 'Route saved' }],
    remove: { label: 'Deactivate', title: 'Deactivate this route?', message: () => 'The route is hidden from guests. Existing bookings are kept.', path: (row) => `admin/taxi/routes/${row.id}`, success: 'Route deactivated', when: (row) => row.status === 'active' },
  },

  'taxi-bookings': {
    title: 'Taxi bookings',
    description: 'Assign drivers and move bookings through their status.',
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
    actions: [{ key: 'update', label: 'Update', title: 'Update taxi booking', fields: taxiBookingFields, method: 'PUT', path: (row) => `admin/taxi/bookings/${row.id}`, success: 'Taxi booking updated' }],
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
    create: { label: 'Add room', title: 'New room', fields: ROOM_FIELDS, defaults: { currency: 'NPR', capacity: 2, totalRooms: 1, availableRooms: 1, status: true } },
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
    { href: '/admin/payments', label: 'Demo payments' },
    { href: '/admin/hotel-reservations', label: 'Hotel reservations' },
    { href: '/admin/taxi-bookings', label: 'Taxi bookings' },
  ] },
  { group: 'Inventory', items: [
    { href: '/admin/hotels', label: 'Hotels' },
    { href: '/admin/taxi-routes', label: 'Taxi routes' },
  ] },
  { group: 'System', items: [
    { href: '/admin/users', label: 'Users' },
    { href: '/admin/audit-logs', label: 'Audit log' },
    { href: '/admin/settings', label: 'Settings' },
  ] },
];

