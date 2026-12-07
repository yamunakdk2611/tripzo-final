import { api, retryAfterSessionExpiry } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type { ApiData, TaxiBooking, TaxiBookingRequest, TaxiRoute } from '@/types/api';

export const taxiService = {
  routes: async (): Promise<TaxiRoute[]> =>
    (await api.get<ApiData<TaxiRoute[]>>(endpoints.taxi.routes)).data,
  book: async (payload: TaxiBookingRequest): Promise<TaxiBooking> =>
    (
      await retryAfterSessionExpiry(() =>
        api.post<ApiData<TaxiBooking>>(endpoints.taxi.bookings, payload),
      )
    ).data,
  booking: async (reference: string): Promise<TaxiBooking> =>
    (await api.get<ApiData<TaxiBooking>>(endpoints.taxi.booking(reference))).data,
  cancel: async (reference: string): Promise<TaxiBooking> =>
    (await api.put<ApiData<TaxiBooking>>(endpoints.taxi.cancelBooking(reference))).data,
};
