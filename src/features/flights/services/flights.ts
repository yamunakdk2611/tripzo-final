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
} from '@/types/api';

export interface FlightSearchQuery {
  from: string;
  to: string;
  date: string;
  cabinClass?: CabinClass;
}

export interface FlightLegSelection {
  flightId: number | string;
  fareId: number | string;
  date: string;
}

export const flightsService = {
  airports: async (): Promise<Airport[]> =>
    (await api.get<ApiData<Airport[]>>(endpoints.airports)).data,
  search: async ({ from, to, date, cabinClass }: FlightSearchQuery): Promise<FlightOption[]> =>
    (
      await api.get<ApiData<FlightOption[]>>(endpoints.flights.search, {
        query: { from, to, date, ...(cabinClass ? { cabinClass } : {}) },
      })
    ).data,
  /** The chosen flight(s) and fare(s), re-checked by the server, plus the fee rates for the price preview. */
  checkout: async (outbound: FlightLegSelection, inbound?: FlightLegSelection | null): Promise<FlightCheckout> =>
    (
      await api.get<ApiData<FlightCheckout>>(endpoints.flights.checkout, {
        query: {
          outFlightId: String(outbound.flightId),
          outFareId: String(outbound.fareId),
          outDate: outbound.date,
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
