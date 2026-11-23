import { api } from "@/shared/api/client";

export interface ScheduleDraft {
  name: string;
  action: "RESTART" | "STOP" | "BACKUP";
  cadence: "ONCE" | "DAILY" | "WEEKLY";
  timezone: string;
  at: string | null;
  time: string | null;
  days: number[];
  stopForBackup: boolean;
  resumeAfterBackup: boolean;
  enabled: boolean;
}
export interface ServiceSchedule extends ScheduleDraft {
  lastRun?: Pick<
    ScheduleRun,
    "id" | "status" | "scheduledAt" | "finishedAt" | "phase" | "errorCode"
  > | null;
  id: string;
  version: number;
  nextRunAt: string | null;
}
export interface ScheduleRun {
  schedule?: { name: string };
  id: string;
  scheduleId: string;
  action: string;
  status: string;
  phase: string;
  errorCode: string | null;
  scheduledAt: string;
  finishedAt: string | null;
  backupId: string | null;
  jobId?: string | null;
  wasRunning: boolean;
}
export interface ScheduleList {
  schedules: ServiceSchedule[];
  limit: number;
}
const base = (id: string) => `/services/${encodeURIComponent(id)}/schedules`;
export interface ScheduleHistory {
  runs: ScheduleRun[];
  nextCursor: string | null;
}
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
