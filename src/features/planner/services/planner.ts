import { api, retryAfterSessionExpiry } from '@/services/api';
import { endpoints } from '@/services/endpoints';
import type {
  ApiData,
  GeneratedPlan,
  PlannerRequest,
  PlannerStatus,
  SavedTripPlan,
  SaveTripPlanRequest,
  TripPlanSummary,
} from '@/types/api';

export const plannerService = {
  status: async (): Promise<PlannerStatus> =>
    (await api.get<ApiData<PlannerStatus>>(endpoints.planner.status)).data,
  /** A stale sign-in cookie is cleared by the first 401, so one retry plans as a visitor. */
  generate: async (request: PlannerRequest, signal?: AbortSignal): Promise<GeneratedPlan> =>
    (
      await retryAfterSessionExpiry(() =>
        api.post<ApiData<GeneratedPlan>>(endpoints.planner.generate, request, { signal }),
      )
    ).data,
  list: async (): Promise<TripPlanSummary[]> =>
    (await api.get<ApiData<TripPlanSummary[]>>(endpoints.planner.plans)).data,
  get: async (id: string): Promise<SavedTripPlan> =>
    (await api.get<ApiData<SavedTripPlan>>(endpoints.planner.plan(id))).data,
  save: async (payload: SaveTripPlanRequest): Promise<SavedTripPlan> =>
    (await api.post<ApiData<SavedTripPlan>>(endpoints.planner.plans, payload)).data,
  update: async (id: string, payload: SaveTripPlanRequest): Promise<SavedTripPlan> =>
    (await api.put<ApiData<SavedTripPlan>>(endpoints.planner.plan(id), payload)).data,
  remove: async (id: string): Promise<{ deleted: boolean }> =>
    (await api.delete<ApiData<{ deleted: boolean }>>(endpoints.planner.plan(id))).data,
};
