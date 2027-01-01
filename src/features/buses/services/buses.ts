import { api, retryAfterSessionExpiry } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  BusBooking,
  BusBookingRequest,
  BusCityPair,
  BusSchedule,
  BusScheduleSuggestion,
  BusSearchQuery,
  BusTrip,
  ServicePricing,
} from '@/types/api';

export const busesService = {
  cities: async (): Promise<BusCityPair[]> =>
    (await api.get<ApiData<BusCityPair[]>>(endpoints.buses.cities)).data,
  search: async ({ from, to, date, passengers, category }: BusSearchQuery): Promise<BusTrip[]> =>
    (
      await api.get<ApiData<BusTrip[]>>(endpoints.buses.search, {
        query: { from, to, date, passengers, category },
      })
    ).data,
  suggestions: async ({ from, to, date, passengers, category }: BusSearchQuery): Promise<BusScheduleSuggestion[]> =>
    (await api.get<ApiData<BusScheduleSuggestion[]>>(endpoints.buses.suggestions, { query: { from, to, date, passengers, category } })).data,
  pricing: async (): Promise<ServicePricing> =>
    (await api.get<ApiData<Record<string, ServicePricing>>>(endpoints.pricing)).data.bus,
  schedule: async (id: number | string, date?: string): Promise<BusSchedule> =>
    (await api.get<ApiData<BusSchedule>>(endpoints.buses.schedule(id), { query: { date } })).data,
  book: async (payload: BusBookingRequest, idempotencyKey: string): Promise<BusBooking> =>
    (
      await retryAfterSessionExpiry(() =>
        api.post<ApiData<BusBooking>>(endpoints.buses.bookings, payload, {
          headers: { 'Idempotency-Key': idempotencyKey },
        }),
      )
    ).data,
  booking: async (reference: string): Promise<BusBooking> =>
    (await api.get<ApiData<BusBooking>>(endpoints.buses.booking(reference))).data,
};
