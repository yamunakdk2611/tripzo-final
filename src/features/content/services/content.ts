import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type { ApiData, Destination, PopularRoutes, Testimonial, TestimonialService } from '@/types/api';

export const contentService = {
  testimonials: async (service?: TestimonialService): Promise<Testimonial[]> =>
    (await api.get<ApiData<Testimonial[]>>(endpoints.testimonials, { query: service ? { service } : {} })).data,
  destinations: async (): Promise<Destination[]> =>
    (await api.get<ApiData<Destination[]>>(endpoints.destinations)).data,
  popularRoutes: async (): Promise<PopularRoutes> =>
    (await api.get<ApiData<PopularRoutes>>(endpoints.popularRoutes)).data,
  subscribe: async (email: string, source: string): Promise<void> => {
    await api.post<ApiData<{ subscribed: true }>>(endpoints.newsletter, { email, source });
  },
};
