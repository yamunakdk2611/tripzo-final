import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type { ApiData, Customer, CustomerCredentials, CustomerRegistration, CustomerTravelBooking } from '@/types/api';

interface CustomerAuthResponse {
  success: true;
  user: Customer;
}

export const accountService = {
  me: async (): Promise<Customer> =>
    (await api.get<ApiData<Customer>>(endpoints.customer.profile)).data,
  login: async (credentials: CustomerCredentials): Promise<Customer> =>
    (await api.post<CustomerAuthResponse>(endpoints.customer.login, credentials)).user,
  register: async (details: CustomerRegistration): Promise<Customer> =>
    (await api.post<CustomerAuthResponse>(endpoints.customer.register, details)).user,
  logout: async (): Promise<ApiData<{ loggedOut: boolean }>> =>
    api.post<ApiData<{ loggedOut: boolean }>>(endpoints.customer.logout),
  bookings: async (): Promise<CustomerTravelBooking[]> =>
    (await api.get<ApiData<CustomerTravelBooking[]>>(endpoints.customer.bookings)).data,
};
