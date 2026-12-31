import { api, ApiError } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type { AdminCredentials, ApiData } from '@/types/api';

type AdminRecord = Record<string, unknown>;

async function guarded<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && typeof window !== 'undefined') {
      window.location.assign(new URL('/admin/login', window.location.origin).toString());
    }
    throw error;
  }
}

export const adminService = {
  login: (credentials: AdminCredentials) => api.post<AdminRecord>(endpoints.admin.login, credentials),
  logout: () => api.post<ApiData<{ loggedOut: boolean }>>(endpoints.admin.logout).catch(() => null),
  dashboard: async (): Promise<AdminRecord> =>
    (await guarded(() => api.get<ApiData<AdminRecord>>(endpoints.admin.dashboard))).data,
  list: async <T = unknown>(path: string): Promise<T> =>
    (await guarded(() => api.get<ApiData<T>>(path))).data,
  lookups: async (map: Record<string, string>): Promise<Record<string, unknown>> => {
    const entries = await Promise.all(
      Object.entries(map).map(async ([key, path]) => [key, await adminService.list(path)] as const),
    );
    return Object.fromEntries(entries);
  },
  save: (method: 'POST' | 'PUT', path: string, body: AdminRecord) =>
    guarded(() => (method === 'POST' ? api.post(path, body) : api.put(path, body))),
  createDriver: async (body: AdminRecord): Promise<AdminRecord> =>
    (await guarded(() => api.post<ApiData<AdminRecord>>('admin/drivers', body))).data,
  driver: async (id: string | number): Promise<AdminRecord> =>
    (await guarded(() => api.get<ApiData<AdminRecord>>(`admin/drivers/${encodeURIComponent(String(id))}`))).data,
  reviewDriver: async (id: string | number, body: AdminRecord): Promise<AdminRecord> =>
    (await guarded(() => api.put<ApiData<AdminRecord>>(`admin/drivers/${encodeURIComponent(String(id))}/review`, body))).data,
  setDriverStatus: async (id: string | number, status: string): Promise<AdminRecord> =>
    (await guarded(() => api.put<ApiData<AdminRecord>>(`admin/drivers/${encodeURIComponent(String(id))}/status`, { status }))).data,
  assignDriverService: async (id: string | number, vehicleTypeId: number): Promise<AdminRecord> =>
    (await guarded(() => api.put<ApiData<AdminRecord>>(`admin/drivers/${encodeURIComponent(String(id))}/service`, { vehicleTypeId }))).data,
  reviewDriverDocument: async (id: string | number, body: AdminRecord): Promise<AdminRecord> =>
    (await guarded(() => api.put<ApiData<AdminRecord>>(`admin/driver-documents/${encodeURIComponent(String(id))}`, body))).data,
  remove: (path: string) => guarded(() => api.delete(path)),
  setBannerActive: (id: string | number, isActive: boolean) =>
    guarded(() => api.put(endpoints.admin.bannerStatus(id), { isActive })),
  uploadBannerImage: async (file: File): Promise<{ imageUrl: string }> => {
    const formData = new FormData();
    formData.append('image', file);
    return (
      await guarded(() =>
        api.post<ApiData<{ imageUrl: string }>>(endpoints.admin.bannerUpload, formData),
      )
    ).data;
  },
  profile: async (): Promise<AdminRecord> =>
    (await guarded(() => api.get<ApiData<AdminRecord>>(endpoints.admin.profile))).data,
  updateProfile: (body: AdminRecord) => guarded(() => api.put(endpoints.admin.profile, body)),
  changePassword: (body: AdminRecord) => guarded(() => api.put(endpoints.admin.password, body)),
  hotel: async (id: string | number): Promise<AdminRecord> =>
    (await guarded(() => api.get<ApiData<AdminRecord>>(endpoints.admin.hotel(id)))).data,
  hotelContent: async (id: string | number): Promise<AdminRecord> =>
    (
      await guarded(() =>
        api.get<ApiData<AdminRecord>>(endpoints.admin.hotelContent(id)),
      )
    ).data,
  saveHotelContent: (id: string | number, body: AdminRecord) =>
    guarded(() =>
      api.put(endpoints.admin.hotelContent(id), body),
    ),
};
