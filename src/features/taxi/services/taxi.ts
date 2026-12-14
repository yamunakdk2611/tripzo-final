import { api, retryAfterSessionExpiry } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type { ApiData, Place, TaxiBooking, TaxiBookingRequest, TaxiQuote, TaxiQuoteRequest, TaxiRoute } from '@/types/api';

export const taxiService = {
  routes: async (): Promise<TaxiRoute[]> =>
    (await api.get<ApiData<TaxiRoute[]>>(endpoints.taxi.routes)).data,
  quote: async (payload: TaxiQuoteRequest): Promise<TaxiQuote> =>
    (await api.post<ApiData<TaxiQuote>>(endpoints.taxi.quote, payload)).data,
  /** The idempotency key makes a retried request return the ride already created. */
  request: async (payload: TaxiBookingRequest, idempotencyKey: string): Promise<TaxiBooking & { duplicate?: boolean }> =>
    (
      await retryAfterSessionExpiry(() =>
        api.post<ApiData<TaxiBooking & { duplicate?: boolean }>>(endpoints.taxi.bookings, payload, {
          headers: { 'Idempotency-Key': idempotencyKey },
        }),
      )
    ).data,
  booking: async (reference: string): Promise<TaxiBooking> =>
    (await api.get<ApiData<TaxiBooking>>(endpoints.taxi.booking(reference))).data,
  cancel: async (reference: string, reason?: string): Promise<TaxiBooking> =>
    (await api.put<ApiData<TaxiBooking>>(endpoints.taxi.cancelBooking(reference), { reason })).data,
  retry: async (reference: string): Promise<TaxiBooking> =>
    (await api.post<ApiData<TaxiBooking>>(endpoints.taxi.retry(reference))).data,
  searchPlaces: async (q: string, signal?: AbortSignal): Promise<Place[]> =>
    (await api.get<ApiData<Place[]>>(endpoints.maps.search, { query: { q }, signal })).data,
  reversePlace: async (lat: number, lng: number): Promise<Place | null> =>
    (await api.get<ApiData<Place | null>>(endpoints.maps.reverse, { query: { lat, lng } })).data,
};
