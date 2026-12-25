import { api } from '@/services/api';
import { endpoints } from '@/services/endpoints';

export interface PageBannerData {
  id: number;
  pageKey: string;
  title: string;
  subtitle: string | null;
  backgroundImage: string;
  foregroundImage: string | null;
  backgroundImageCredit: string | null;
  backgroundImageSourceUrl: string | null;
  buttonText: string | null;
  buttonLink: string | null;
  secondaryButtonText: string | null;
  secondaryButtonLink: string | null;
  isActive: boolean;
  displayOrder: number;
  startAt: string | null;
  endAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ApiData<T> {
  data: T;
}

export const pageBannerService = {
  forPage: async (pageKey: string): Promise<PageBannerData | null> =>
    (await api.get<ApiData<PageBannerData | null>>(endpoints.banners.forPage(pageKey))).data,
  active: async (): Promise<PageBannerData[]> =>
    (await api.get<ApiData<PageBannerData[]>>(endpoints.banners.list)).data,
};
