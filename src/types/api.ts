export interface ApiData<T> {
  success: true;
  data: T;
  message?: string;
}

export interface Airport {
  id: number;
  iata_code: string;
  airport_name: string;
  city: string;
  country_code: string;
}

export interface FlightRoutePair {
  fromCode: string;
  fromCity: string;
  fromCountry: string;
  toCode: string;
  toCity: string;
  toCountry: string;
}

export type CabinClass = 'economy' | 'premium_economy' | 'business' | 'first';
export type PassengerType = 'ADULT' | 'CHILD' | 'INFANT';

/** One price Tripzo holds for a flight. Only `bookable` fares (published, priced) can be booked. */
export interface FlightFare {
  id: number;
  cabinClass: CabinClass;
  fareType: string;
  price: number | null;
  currency: string;
  status: 'published' | 'unverified';
  bookable: boolean;
  refundable: boolean | null;
  baggageKg: number | null;
  cabinBaggageKg: number | null;
  cancellationPolicy: string | null;
  bookingConditions: string | null;
  validUntil: string | null;
  source: string | null;
  verifiedAt: string | null;
}

/** A scheduled flight on one date, with the fares Tripzo has for it. Times are local to each airport. */
export interface FlightOption {
  id: number;
  source: 'database';
  airline: string;
  airlineCode: string;
  airlineLogo: string | null;
  flightNumber: string;
  fromCode: string;
  fromCity: string;
  fromAirport: string;
  fromCountry: string;
  toCode: string;
  toCity: string;
  toAirport: string;
  toCountry: string;
  scope: 'domestic' | 'international';
  travelDate: string;
  arrivalDate: string;
  dep: string;
  arr: string;
  arrivalDayOffset: number;
  mins: number;
  departsAt: string;
  stops: number;
  operatingDays: string[] | null;
  validFrom: string;
  validUntil: string | null;
  schedule: { dataSource: string | null; sourceUrl: string | null; checkedOn: string | null; verified: boolean };
  aircraft: string | null;
  baggageKg: number | null;
  cabinBaggageKg: number | null;
  seatCapacity: number | null;
  seatsAvailable: number | null;
  /** Signed local-time difference from the requested departure time; null for Any Time searches. */
  departureTimeDifferenceMinutes: number | null;
  seatSelection: boolean;
  fares: FlightFare[];
  lowestFare: { id: number; price: number; currency: string } | null;
}

/** A flight with the one fare chosen for checkout. */
export interface FlightOffer extends Omit<FlightOption, 'fares' | 'lowestFare'> {
  fare: FlightFare;
  fareId: number;
  price: number;
  currency: string;
  cabinClass: CabinClass;
}

export interface FlightPricing {
  discountPercent: number;
  taxPercent: number;
  serviceFee: number;
  childFarePercent: number;
  infantFarePercent: number;
}

export interface FlightCheckout {
  outbound: FlightOffer;
  inbound: FlightOffer | null;
  pricing: FlightPricing;
}

export interface FlightLegRequest {
  flightId: string;
  fareId: string;
  date: string;
  from: string;
  to: string;
}

export interface FlightPassengerInput {
  type: PassengerType;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: 'male' | 'female' | 'other';
  nationality: string;
  documentType: 'passport' | 'citizenship' | 'national_id' | 'other' | null;
  documentNumber: string | null;
  documentCountry: string | null;
  documentExpiry: string | null;
}

export interface CreateFlightBookingRequest {
  source: 'database';
  tripType: 'one_way' | 'round_trip';
  cabinClass: CabinClass;
  outbound: FlightLegRequest;
  inbound?: FlightLegRequest;
  passengers: FlightPassengerInput[];
  contact: { email: string; phone: string };
}

export interface FlightBookingLeg {
  date: string;
  arrivalDate: string;
  airline: string;
  airlineCode: string;
  airlineLogo: string | null;
  flightNumber: string;
  fromCode: string;
  fromCity: string;
  fromAirport: string;
  toCode: string;
  toCity: string;
  toAirport: string;
  scope: 'domestic' | 'international';
  departureTime: string;
  arrivalTime: string;
  arrivalDayOffset: number;
  minutes: number | null;
  aircraft: string | null;
  dataSource: string | null;
  cabinClass: CabinClass | null;
  fareType: string | null;
  fareStatus: string | null;
  refundable: boolean | null;
  baggageKg: number | null;
  cabinBaggageKg: number | null;
  cancellationPolicy: string | null;
  bookingConditions: string | null;
}

export interface FlightBookingPassenger {
  name: string;
  type: PassengerType;
  gender: string | null;
  nationality: string | null;
  documentType: string | null;
  documentNumber: string | null;
  documentCountry: string | null;
  seat: string | null;
  returnSeat: string | null;
}

export interface FlightBooking {
  reference: string;
  itineraryNumber: string | null;
  totalAmount: number;
  currency: string;
  status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  isDemo: boolean;
  tripType: 'one_way' | 'round_trip';
  cabinClass: CabinClass;
  travelDate: string;
  returnDate: string | null;
  contactEmail: string;
  contactPhone: string;
  baseAmount: number;
  addonsAmount: number;
  discount: number;
  tax: number;
  serviceFee: number;
  createdAt: string;
  confirmedAt: string | null;
  holdExpiresInSeconds: number;
  outbound: FlightBookingLeg | null;
  inbound: FlightBookingLeg | null;
  paymentStatus: 'PENDING' | 'SIMULATED_SUCCESS' | 'FAILED' | null;
  paymentProvider: string | null;
  paidAt: string | null;
  passengers: FlightBookingPassenger[];
  ticketIssued: false;
  duplicate?: boolean;
}

export type PaymentProvider = 'esewa' | 'khalti' | 'simulated';

export interface PaymentMethods {
  simulated: boolean;
  esewa: boolean;
  khalti: boolean;
  currency: string;
}

export type GatewayCheckout =
  | { provider: 'esewa'; method: 'form'; action: string; fields: Record<string, string> }
  | { provider: 'khalti'; method: 'redirect'; url: string }
  | { provider: 'simulated'; method: 'simulated'; transactionReference: string; amount: number; currency: string };

export type SimulatedOutcome = 'success' | 'failure' | 'cancel';

export interface GatewayVerification<TBooking = FlightBooking> {
  outcome: 'paid' | 'pending' | 'failed' | 'cancelled';
  gatewayStatus?: string;
  booking: TBooking;
}

export interface GatewayReturnPayload {
  provider: PaymentProvider;
  data?: string;
  pidx?: string;
  cancelled?: boolean;
}

export type CheckoutService = 'flight' | 'hotel' | 'taxi' | 'bus';

export interface HotelSummary {
  id: number;
  name: string;
  slug: string;
  description: string;
  address: string;
  city: string;
  country: string;
  starRating: number;
  rating: number;
  imageUrl: string | null;
  startingPrice: number | string | null;
  roomCount: number;
  [key: string]: unknown;
}

export interface HotelRoomAvailability {
  id: number;
  roomName: string;
  roomType: string;
  description: string | null;
  capacity: number;
  bedType: string | null;
  pricePerNight: number;
  currency: string;
  availableRooms: number;
  totalPrice: number;
  nights: number;
  rooms: number;
}

export interface HotelDetails extends HotelSummary {
  images: Array<Record<string, unknown>>;
  amenities: Array<Record<string, unknown>>;
  rooms: Array<Record<string, unknown>>;
  nearbyPlaces: Array<Record<string, unknown>>;
}

export interface HotelReservationRequest {
  hotelId: number;
  roomId: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  paymentMethod: 'cash';
}

export interface HotelAvailabilityQuery {
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
}

export interface HotelReservation {
  bookingReference: string;
  status: string;
  [key: string]: unknown;
}

export interface TaxiRoute {
  id: number;
  slug: string;
  pickupLocation: string;
  destination: string;
  fare: number;
  currency: string;
  estimatedMinutes: number;
  estimatedDistanceKm: number | null;
  maxPassengers: number;
  vehicleType: string;
  [key: string]: unknown;
}

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string | null;
}

export interface Place extends MapPoint {
  label: string;
  fullAddress: string | null;
}

export interface TaxiQuoteRequest {
  routeId?: number;
  pickup?: MapPoint;
  dropoff?: MapPoint;
}

export interface TaxiVehicleOption {
  vehicleTypeId: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  passengerCapacity: number;
  luggageCapacity: number;
  typicalEtaMinutes: number | null;
  currency: string;
  baseFare: number;
  distanceFare: number;
  subtotal: number;
  discount: number;
  tax: number;
  serviceFee: number;
  total: number;
  driversNearby: number;
}

export interface TaxiQuote {
  rideType: 'route' | 'on_demand';
  routeId: number | null;
  pickup: MapPoint;
  dropoff: MapPoint;
  distanceKm: number;
  minutes: number;
  polyline: string | null;
  searchRadiusKm: number;
  options: TaxiVehicleOption[];
}

export interface TaxiBookingRequest extends TaxiQuoteRequest {
  vehicleTypeId: number;
  passengers: number;
  when: 'now' | 'later';
  pickupDate?: string;
  pickupTime?: string;
  paymentMethod: 'cash' | 'online';
  contactPhone: string;
  pickupNote?: string;
}

export interface TaxiBooking {
  bookingReference: string;
  status: string;
  [key: string]: unknown;
}

export type AccountRole = 'customer' | 'driver' | 'provider';

export interface Customer {
  id: number;
  fullName: string;
  email: string;
  phone?: string | null;
  role: AccountRole;
  home: string;
  unreadNotifications?: number;
}

export interface AppNotification {
  id: number;
  category: string;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationList {
  unread: number;
  items: AppNotification[];
}

export interface PaymentRecord {
  id: number;
  transactionReference: string;
  bookingType: 'flight' | 'hotel' | 'taxi' | 'bus';
  bookingReference: string;
  transactionType: 'payment' | 'refund';
  provider: string;
  amount: number;
  currency: string;
  status: string;
  failureReason: string | null;
  completedAt: string | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface RefundRecord {
  id: number;
  refundReference: string;
  bookingType: string;
  bookingReference: string;
  paidAmount: number;
  refundAmount: number;
  currency: string;
  reason: string;
  policyNote: string | null;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  refundTransactionReference: string | null;
  createdAt: string;
  [key: string]: unknown;
}

export interface CancellationPreview {
  service: string;
  reference: string;
  status: string;
  cancellable: boolean;
  blockedReason: string | null;
  paid: boolean;
  paidAmount: number;
  refundAmount: number;
  currency: string;
  hoursUntilStart: number | null;
  policyNote: string;
}

export interface SupportMessage {
  id: number;
  authorRole: string;
  authorName: string | null;
  type: 'message' | 'internal_note' | 'status_change' | 'assignment';
  body: string;
  createdAt: string;
  attachments: { id: number; name: string; mimeType: string; sizeBytes: number }[];
}

export interface SupportTicket {
  id: number;
  reference: string;
  category: string;
  categoryLabel: string;
  subject: string;
  bookingReference: string | null;
  status: string;
  statusLabel: string;
  priority: string;
  resolution: string | null;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface SupportTicketSummary extends SupportTicket {
  /** Number of visible messages. */
  messages: number;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: SupportMessage[];
}

export interface Receipt extends PaymentRecord {
  customerName: string | null;
  customerEmail: string | null;
  relatedReference: string | null;
}

export interface CustomerCredentials {
  email: string;
  password: string;
}

export type AdminCredentials = CustomerCredentials;

export interface CustomerRegistration extends CustomerCredentials {
  fullName: string;
  phone?: string;
}

export interface CustomerTravelBooking {
  bookingReference: string;
  bookingType: 'flight' | 'hotel' | 'taxi' | 'bus';
  title: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  travellers: number;
  amount: number;
  currency: string;
  paymentStatus: string;
  status: string;
  rating?: number | null;
  canRate?: boolean;
}

export type TestimonialService = 'general' | 'flight' | 'hotel' | 'taxi';

export interface Testimonial {
  id: number;
  authorName: string;
  authorLocation: string | null;
  avatarUrl: string | null;
  rating: number;
  quote: string;
  service: TestimonialService;
}

export interface Destination {
  slug: string;
  name: string;
  region: string | null;
  summary: string;
  /** Official page the summary is based on. */
  sourceUrl: string | null;
  bestTime: string | null;
  image: { url: string; alt: string; credit: string | null; sourceUrl: string | null } | null;
  /** Present only when the airport is active; `schedules` counts flights into it that can still be booked. */
  airport: { code: string; city: string; schedules: number } | null;
  hotels: { city: string; count: number } | null;
  buses: { city: string; departures: number } | null;
}

export interface PopularFlightRoute {
  fromCode: string;
  fromCity: string;
  toCode: string;
  toCity: string;
  schedules: number;
  airlines: number;
}

export interface PopularBusRoute {
  fromCity: string;
  toCity: string;
  departures: number;
  fromFare: number | null;
  currency: string;
  nextDate: string;
}

export interface PopularRoutes {
  flights: PopularFlightRoute[];
  buses: PopularBusRoute[];
}

export interface ServicePricing {
  discountPercent: number;
  taxPercent: number;
  serviceFee: number;
}

export type BusCategory = 'bus' | 'jeep';

export interface BusCityPair {
  fromCity: string;
  toCity: string;
}

export interface BusStop {
  name: string;
  type: 'boarding' | 'dropping' | 'both' | 'rest';
  minutesFromDeparture: number | null;
}

export interface BusTrip {
  id: number;
  operator: string;
  operatorLogo: string | null;
  operatorPhone: string | null;
  luggagePolicy: string | null;
  cancellationPolicy: string | null;
  vehicleCategory: BusCategory;
  busNumber: string;
  busType: string;
  amenities: string[];
  fromCity: string;
  toCity: string;
  boardingPoint: string | null;
  droppingPoint: string | null;
  stops: BusStop[];
  distanceKm: number | null;
  departureAt: string;
  arrivalAt: string;
  durationMinutes: number;
  fare: number;
  currency: string;
  scheduleStatus: string;
  totalSeats: number;
  availableSeats: number;
  departureTimeDifferenceMinutes?: number | null;
}

export type BusSeatRow =
  | { row: number; left: string[]; right: string[]; back?: undefined }
  | { row: number; back: string[]; left?: undefined; right?: undefined };

export interface BusSchedule extends BusTrip {
  layout: BusSeatRow[];
  reservedSeats: string[];
  occupiedSeats: string[];
  points: { boarding: string[]; dropping: string[] };
}

export interface BusScheduleSuggestion {
  date: string;
  departures: BusTrip[];
}

export interface BusSearchQuery {
  from: string;
  to: string;
  date: string;
  passengers?: number;
  category?: BusCategory | '';
  departureTime?: string;
}

export interface BusPassenger {
  seat: string;
  fullName: string;
  age: number;
  gender: 'male' | 'female' | 'other' | null;
}

export interface BusBookingRequest {
  scheduleId: number;
  travelDate: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  boardingPoint?: string;
  droppingPoint?: string;
  passengers: BusPassenger[];
}

export interface BusBooking {
  bookingReference: string;
  travelDate: string;
  boardingPoint: string | null;
  droppingPoint: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  seatCount: number;
  subtotal: number;
  discount: number;
  tax: number;
  serviceFee: number;
  totalAmount: number;
  currency: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  paymentProvider: string | null;
  attemptPaymentStatus: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'REFUND_PENDING' | 'REFUNDED' | null;
  createdAt: string;
  holdExpired: boolean;
  holdExpiresInSeconds: number;
  passengers: BusPassenger[];
  trip: Omit<BusTrip, 'availableSeats'>;
}

// ---------- Trip planner ----------

export type PlannerCurrency = 'NPR' | 'USD' | 'INR';
export type TravelMode =
  | 'bus'
  | 'tourist_bus'
  | 'jeep'
  | 'private_vehicle'
  | 'flight'
  | 'taxi'
  | 'walk'
  | 'trek'
  | 'boat'
  | 'none';

export interface PlannerStatus {
  available: boolean;
  provider: string;
  model: string | null;
}

/** What the planner form sends; empty fields are read from `request` or defaulted on the server. */
export interface PlannerRequest {
  request: string;
  origin: string;
  destination: string;
  days: number | '';
  startDate: string;
  travelers: number | '';
  budget: number | '';
  currency: PlannerCurrency | '';
  style: string;
  interests: string[];
  transport: string;
}

export interface PlannerPreferences {
  request: string;
  origin: string;
  destination: string;
  days: number;
  startDate: string | null;
  travelers: number;
  budget: number | null;
  currency: PlannerCurrency;
  style: string;
  interests: string[];
  transport: string;
}

export interface PlanDay {
  day: number;
  title: string;
  overnight: string;
  travel: {
    from: string;
    to: string;
    mode: TravelMode;
    hours: number | null;
    distanceKm: number | null;
    notes: string;
  } | null;
  activities: { time: 'morning' | 'afternoon' | 'evening' | 'full_day'; title: string; details: string }[];
  stay: { suggestion: string; tripzoHotelId: number | null; costPerNight: number | null } | null;
  meals: { notes: string; costPerPerson: number | null };
}

export interface TripItinerary {
  inNepal: boolean;
  outOfScopeReason: string | null;
  title: string;
  summary: string;
  origin: string;
  destination: string;
  bestTimeNote: string | null;
  days: PlanDay[];
  transportOptions: {
    mode: TravelMode;
    route: string;
    hours: number | null;
    costPerPerson: number | null;
    notes: string;
    tripzoRef: string | null;
  }[];
  budget: {
    transport: number;
    accommodation: number;
    food: number;
    activities: number;
    permitsAndFees: number;
    other: number;
    notes: string;
  };
  permits: { name: string; cost: number | null; notes: string }[];
  tips: string[];
  restrictions: string[];
  assumptions: string[];
}

export interface PlannerInventory {
  destination: { slug: string; name: string; region: string | null; summary: string; sourceUrl: string | null } | null;
  hotels: {
    id: number;
    name: string;
    city: string;
    starRating?: number | null;
    rating?: number | null;
    propertyType?: string | null;
    pricePerNight?: number | null;
    currency?: string;
    availableForDates?: boolean | null;
    imageUrl?: string | null;
    href: string;
  }[];
  buses: {
    ref: string;
    fromCity: string;
    toCity: string;
    upcomingDepartures: number;
    departuresOnTravelDate: number | null;
    fromFare: number | null;
    currency: string;
    nextDate: string;
    typicalMinutes: number | null;
    href: string;
  }[];
  flights: {
    ref: string;
    fromCode: string;
    toCode: string;
    fromCity: string;
    toCity: string;
    schedules: number;
    lowestPublishedFare: number;
    currency: string;
    flightsOnTravelDate: { flightNumber: string; airline: string; departs: string; arrives: string; minutes: number; fare: number; currency: string; seatsLeft: number | null }[] | null;
    href: string;
  }[];
  taxis: {
    ref: string;
    id: number;
    pickupLocation: string;
    destination: string;
    fare: number;
    currency: string;
    estimatedMinutes: number;
    vehicleType: string;
    maxPassengers: number;
    href: string;
  }[];
}

export interface PlanTotals {
  estimatedTotal: number;
  currency: string;
  budget: number | null;
  withinBudget: boolean | null;
  perPerson: number;
}

export interface GeneratedPlan {
  preferences: PlannerPreferences;
  plan: TripItinerary;
  inventory: PlannerInventory;
  totals: PlanTotals;
  model: string;
  generatedAt: string;
}

export interface TripPlanSummary {
  id: string;
  title: string;
  origin: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  days: number;
  travelers: number;
  budget: number | null;
  currency: string;
  estimatedTotal: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedTripPlan extends TripPlanSummary {
  preferences: PlannerPreferences;
  plan: TripItinerary;
  model: string | null;
  generatedAt: string | null;
  inventory: PlannerInventory;
  totals: PlanTotals;
}

export interface SaveTripPlanRequest {
  title: string;
  startDate: string | null;
  preferences?: PlannerPreferences;
  plan: TripItinerary;
  model?: string | null;
  generatedAt?: string | null;
}
