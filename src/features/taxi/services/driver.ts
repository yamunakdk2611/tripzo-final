import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type { ApiData } from '@/types/api';

type DriverRecord = Record<string, unknown>;

export const driverService = {
  dashboard: async (): Promise<DriverRecord> =>
    (await api.get<ApiData<DriverRecord>>(endpoints.driver.dashboard)).data,
  history: async (): Promise<DriverRecord[]> =>
    (await api.get<ApiData<DriverRecord[]>>(endpoints.driver.rides)).data,
  updateProfile: async (body: DriverRecord): Promise<DriverRecord> =>
    (await api.put<ApiData<DriverRecord>>(endpoints.driver.profile, body)).data,
  uploadDocument: async (documentType: string, file: File): Promise<DriverRecord[]> => {
    const form = new FormData();
    form.append('documentType', documentType);
    form.append('files', file);
    return (await api.post<ApiData<DriverRecord[]>>(endpoints.driver.documents, form)).data;
  },
  documentUrl: (id: number) => `/api/${endpoints.driver.document(id)}`,
  availability: async (body: DriverRecord): Promise<DriverRecord> =>
    (await api.put<ApiData<DriverRecord>>(endpoints.driver.availability, body)).data,
  location: async (lat: number, lng: number): Promise<DriverRecord> =>
    (await api.post<ApiData<DriverRecord>>(endpoints.driver.location, { lat, lng })).data,
  accept: async (reference: string): Promise<DriverRecord> =>
    (await api.post<ApiData<DriverRecord>>(endpoints.driver.rideAction(reference, 'accept'))).data,
  reject: async (reference: string): Promise<DriverRecord> =>
    (await api.post<ApiData<DriverRecord>>(endpoints.driver.rideAction(reference, 'reject'))).data,
  updateRide: async (reference: string, status: string, cashCollected = false): Promise<DriverRecord> =>
    (await api.post<ApiData<DriverRecord>>(endpoints.driver.rideAction(reference, 'status'), { status, cashCollected })).data,
  handBack: async (reference: string, reason: string): Promise<DriverRecord> =>
    (await api.post<ApiData<DriverRecord>>(endpoints.driver.rideAction(reference, 'hand-back'), { reason })).data,
  noShow: async (reference: string, note: string): Promise<DriverRecord> =>
    (await api.post<ApiData<DriverRecord>>(endpoints.driver.rideAction(reference, 'no-show'), { note })).data,
};
