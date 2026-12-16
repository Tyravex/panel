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

export interface ScheduleHistory {
  runs: ScheduleRun[];
  nextCursor: string | null;
}
