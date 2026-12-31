import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  Airport,
  CabinClass,
  CreateFlightBookingRequest,
  FlightBooking,
  FlightCheckout,
  FlightOption,
  FlightRoutePair,
} from '@/types/api';

export interface FlightSearchQuery {
  from: string;
  to: string;
  date: string;
  cabinClass?: CabinClass;
  departureTime?: string;
  seatsNeeded?: number;
}

export interface FlightLegSelection {
  flightId: number | string;
  fareId: number | string;
  date: string;
}

export const flightsService = {
  airports: async (): Promise<Airport[]> =>
    (await api.get<ApiData<Airport[]>>(endpoints.airports)).data,
  routes: async (date?: string): Promise<FlightRoutePair[]> =>
    (await api.get<ApiData<FlightRoutePair[]>>(endpoints.flights.routes, { query: date ? { date } : {} })).data,
  search: async ({ from, to, date, cabinClass, departureTime, seatsNeeded }: FlightSearchQuery): Promise<FlightOption[]> =>
    (
      await api.get<ApiData<FlightOption[]>>(endpoints.flights.search, {
        query: {
          from,
          to,
          date,
          ...(cabinClass ? { cabinClass } : {}),
          ...(departureTime ? { departureTime } : {}),
          ...(seatsNeeded ? { seatsNeeded: String(seatsNeeded) } : {}),
        },
      })
    ).data,
  /** The chosen flight(s) and fare(s), re-checked by the server, plus the fee rates for the price preview. */
  checkout: async (outbound: FlightLegSelection, inbound?: FlightLegSelection | null, seatsNeeded = 1): Promise<FlightCheckout> =>
    (
      await api.get<ApiData<FlightCheckout>>(endpoints.flights.checkout, {
        query: {
          outFlightId: String(outbound.flightId),
          outFareId: String(outbound.fareId),
          outDate: outbound.date,
          seatsNeeded: String(seatsNeeded),
          ...(inbound ? { retFlightId: String(inbound.flightId), retFareId: String(inbound.fareId), retDate: inbound.date } : {}),
        },
      })
    ).data,
  createBooking: async (payload: CreateFlightBookingRequest, idempotencyKey: string): Promise<FlightBooking> =>
    (
      await api.post<ApiData<FlightBooking>>(endpoints.flights.booking, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    ).data,
  getBooking: async (reference: string): Promise<FlightBooking> =>
    (await api.get<ApiData<FlightBooking>>(endpoints.flights.bookingByReference(reference))).data,
};
