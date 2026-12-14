import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  CancellationPreview,
  Customer,
  CustomerCredentials,
  CustomerRegistration,
  CustomerTravelBooking,
  NotificationList,
  PaymentRecord,
  Receipt,
  RefundRecord,
  SupportTicketDetail,
  SupportTicketSummary,
} from '@/types/api';

interface CustomerAuthResponse {
  success: true;
  user: Customer;
}

export type BookingService = 'flight' | 'hotel' | 'bus';

export interface CancellationResult {
  reference: string;
  status: 'CANCELLED';
  refund: RefundRecord | null;
  policyNote: string;
}

/** Builds the multipart body for a support message with optional evidence files. */
function supportForm(fields: Record<string, string | undefined>, files: File[] = []): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value) form.append(key, value);
  for (const file of files) form.append('files', file);
  return form;
}

export const accountService = {
  /** The signed-in account, or null for visitors. */
  me: async (): Promise<Customer | null> =>
    (await api.get<ApiData<Customer | null>>(endpoints.customer.profile)).data,
  login: async (credentials: CustomerCredentials): Promise<Customer> =>
    (await api.post<CustomerAuthResponse>(endpoints.customer.login, credentials)).user,
  register: async (details: CustomerRegistration): Promise<Customer> =>
    (await api.post<CustomerAuthResponse>(endpoints.customer.register, details)).user,
  logout: async (): Promise<ApiData<{ loggedOut: boolean }>> =>
    api.post<ApiData<{ loggedOut: boolean }>>(endpoints.customer.logout),
  bookings: async (): Promise<CustomerTravelBooking[]> =>
    (await api.get<ApiData<CustomerTravelBooking[]>>(endpoints.customer.bookings)).data,

  payments: async (): Promise<{ transactions: PaymentRecord[]; refunds: RefundRecord[] }> =>
    (await api.get<ApiData<{ transactions: PaymentRecord[]; refunds: RefundRecord[] }>>(endpoints.customer.payments)).data,
  receipt: async (reference: string): Promise<Receipt> =>
    (await api.get<ApiData<Receipt>>(endpoints.customer.receipt(reference))).data,
  rate: async (body: { bookingReference: string; rating: number; comment?: string }) =>
    (await api.post<ApiData<{ rating: number }>>(endpoints.customer.ratings, body)).data,
  cancellationPreview: async (service: BookingService, reference: string): Promise<CancellationPreview> =>
    (await api.get<ApiData<CancellationPreview>>(endpoints.customer.cancellation(service, reference))).data,
  cancel: async (service: BookingService, reference: string, body: { reason?: string; expectedRefund: number }): Promise<CancellationResult> =>
    (await api.post<ApiData<CancellationResult>>(endpoints.customer.cancellation(service, reference), body)).data,

  updateProfile: async (body: { fullName: string; phone?: string }): Promise<Customer> =>
    (await api.put<ApiData<Customer>>(endpoints.account.profile, body)).data,
  changePassword: async (body: { currentPassword: string; newPassword: string }) =>
    (await api.put<ApiData<{ changed: boolean }>>(endpoints.account.password, body)).data,
  notifications: async (): Promise<NotificationList> =>
    (await api.get<ApiData<NotificationList>>(endpoints.account.notifications)).data,
  markNotificationsRead: async (ids: number[] | 'all'): Promise<NotificationList> =>
    (await api.post<ApiData<NotificationList>>(endpoints.account.notificationsRead, { ids })).data,

  tickets: async (): Promise<SupportTicketSummary[]> =>
    (await api.get<ApiData<SupportTicketSummary[]>>(endpoints.account.tickets)).data,
  ticket: async (reference: string): Promise<SupportTicketDetail> =>
    (await api.get<ApiData<SupportTicketDetail>>(endpoints.account.ticket(reference))).data,
  openTicket: async (
    fields: { category: string; subject: string; message: string; bookingReference?: string },
    files: File[] = [],
  ): Promise<SupportTicketDetail> =>
    (await api.post<ApiData<SupportTicketDetail>>(endpoints.account.tickets, supportForm(fields, files))).data,
  replyToTicket: async (reference: string, message: string, files: File[] = []): Promise<SupportTicketDetail> =>
    (await api.post<ApiData<SupportTicketDetail>>(endpoints.account.ticketReplies(reference), supportForm({ message }, files))).data,
  closeTicket: async (reference: string): Promise<SupportTicketDetail> =>
    (await api.post<ApiData<SupportTicketDetail>>(endpoints.account.ticketClose(reference))).data,
  attachmentUrl: (id: number) => `/api/${endpoints.account.attachment(id)}`,
};
