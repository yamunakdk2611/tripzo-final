import { api, retryAfterSessionExpiry } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  HotelAvailabilityQuery,
  HotelDetails,
  HotelReservation,
  HotelReservationRequest,
  HotelRoomAvailability,
  HotelSummary,
} from '@/types/api';

export const staysService = {
  hotels: async (): Promise<HotelSummary[]> =>
    (await api.get<ApiData<HotelSummary[]>>(endpoints.hotels.list)).data,
  hotel: async (slugOrId: string | number): Promise<HotelDetails> =>
    (await api.get<ApiData<HotelDetails>>(endpoints.hotels.bySlugOrId(slugOrId))).data,
  availability: async (
    hotelId: string | number,
    query: HotelAvailabilityQuery,
  ): Promise<HotelRoomAvailability[]> =>
    (
      await api.get<ApiData<HotelRoomAvailability[]>>(endpoints.hotels.availability(hotelId), {
        query: { ...query },
      })
    ).data,
  reserve: async (payload: HotelReservationRequest): Promise<HotelReservation> =>
    (
      await retryAfterSessionExpiry(() =>
        api.post<ApiData<HotelReservation>>(endpoints.hotels.reservations, payload),
      )
    ).data,
  reservation: async (reference: string): Promise<HotelReservation> =>
    (await api.get<ApiData<HotelReservation>>(endpoints.hotels.reservation(reference))).data,
  cancel: async (reference: string): Promise<HotelReservation> =>
    (await api.put<ApiData<HotelReservation>>(endpoints.hotels.cancelReservation(reference))).data,
};
