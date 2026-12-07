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

export interface FlightOption {
  id: number | string;
  source: 'database';
  fareId?: number | string;
  airline: string;
  airlineCode?: string;
  flightNumber: string;
  fromCode: string;
  fromCity?: string;
  toCode: string;
  toCity?: string;
  dep: string;
  arr: string;
  mins?: number;
  price: number | string;
  currency: string;
  [key: string]: unknown;
}

export interface FlightPassenger {
  name: string;
  email: string;
  phone: string;
  doc: string;
}

export interface CreateFlightBookingRequest {
  source: FlightOption['source'];
  from: string;
  to: string;
  date: string;
  flightId?: string;
  fareId?: string;
  passengers: FlightPassenger[];
}

export interface FlightBooking {
  reference: string;
  totalAmount: number;
  currency: string;
  status: string;
  travelDate: string;
  [key: string]: unknown;
}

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

export interface TaxiBookingRequest {
  routeId: number;
  customerName: string;
  customerPhone: string;
  pickupDate: string;
  pickupTime: string;
  passengers: number;
  paymentMethod: 'cash';
}

export interface TaxiBooking {
  bookingReference: string;
  status: string;
  [key: string]: unknown;
}

export interface Customer {
  id: number;
  fullName: string;
  email: string;
  role: 'customer';
}

export interface CustomerCredentials {
  email: string;
  password: string;
}

export type AdminCredentials = CustomerCredentials;

export interface CustomerRegistration extends CustomerCredentials {
  fullName: string;
}

export interface CustomerTravelBooking {
  bookingReference: string;
  bookingType: 'hotel' | 'taxi';
  title: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  travellers: number;
  amount: number;
  currency: string;
  paymentStatus: string;
  status: string;
}
