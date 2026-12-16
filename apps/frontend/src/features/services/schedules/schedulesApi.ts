import type {
  ScheduleDraft,
  ServiceSchedule,
  ScheduleList,
  ScheduleHistory,
} from "@shared/types";
export type {
  ScheduleDraft,
  ServiceSchedule,
  ScheduleRun,
  ScheduleList,
  ScheduleHistory,
} from "@shared/types";
import { api } from "@/shared/api/client";
const base = (id: string) => `/services/${encodeURIComponent(id)}/schedules`;
export const schedulesApi = {
  history: async (
    id: string,
    filters: Record<string, string>,
    signal?: AbortSignal,
  ) =>
    (
      await api.get<ScheduleHistory>(`${base(id)}/history`, {
        params: filters,
        signal,
      })
    ).data,
  list: async (id: string, signal?: AbortSignal) =>
    (await api.get<ScheduleList>(base(id), { signal })).data,
  save: async (id: string, value: ScheduleDraft, previous?: ServiceSchedule) =>
    previous
      ? api.patch(`${base(id)}/${encodeURIComponent(previous.id)}`, {
          ...value,
          version: previous.version,
        })
      : api.post(base(id), value),
  toggle: async (id: string, schedule: ServiceSchedule) =>
    api.patch(`${base(id)}/${encodeURIComponent(schedule.id)}`, {
      enabled: !schedule.enabled,
      version: schedule.version,
    }),
  remove: async (id: string, schedule: ServiceSchedule) =>
    api.delete(`${base(id)}/${encodeURIComponent(schedule.id)}`, {
      params: { version: schedule.version },
    }),
};
