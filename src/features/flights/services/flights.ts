import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  Airport,
  CreateFlightBookingRequest,
  FlightBooking,
  FlightOption,
} from '@/types/api';

export interface FlightSearchQuery {
  from: string;
  to: string;
  date: string;
}

export const flightsService = {
  airports: async (): Promise<Airport[]> =>
    (await api.get<ApiData<Airport[]>>(endpoints.airports)).data,
  search: async ({ from, to, date }: FlightSearchQuery): Promise<FlightOption[]> =>
    (await api.get<ApiData<FlightOption[]>>(endpoints.flights.search, { query: { from, to, date } })).data,
  createBooking: async (
    payload: CreateFlightBookingRequest,
    idempotencyKey: string,
  ): Promise<FlightBooking> =>
    (
      await api.post<ApiData<FlightBooking>>(endpoints.flights.booking, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    ).data,
  getBooking: async (reference: string): Promise<FlightBooking> =>
    (await api.get<ApiData<FlightBooking>>(endpoints.flights.bookingByReference(reference))).data,
  payDemo: async (reference: string): Promise<FlightBooking> =>
    (await api.post<ApiData<FlightBooking>>(endpoints.flights.demoPayment(reference))).data,
};
