export type DatabaseTaskKind =
  "BACKUP" | "EXPORT" | "RESTORE" | "IMPORT" | "CLONE";
export type DatabaseTaskStatus =
  "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "UNKNOWN" | "SKIPPED";
export interface DatabaseTaskSummary {
  id: string;
  kind: DatabaseTaskKind;
  status: DatabaseTaskStatus;
  phase: string;
  bytes: string;
  errorCode: string | null;
  createdAt: string;
  finishedAt: string | null;
  destinationId?: string;
}
export interface DatabaseBackupSummary {
  id: string;
  engine: string;
  format: string;
  origin: string;
  bytes: string;
  sha256: string;
  createdAt: string;
}
export interface DatabaseBackupSchedule {
  enabled: boolean;
  hour: number;
  minute: number;
  keep: number;
  maxBytes: number;
  userId: string;
  nextAt?: string | null;
}
export interface DatabaseWorkspace {
  state: "ready" | "migration-required";
  backups: DatabaseBackupSummary[];
  operations: DatabaseTaskSummary[];
  schedule: DatabaseBackupSchedule | null;
  capabilities: {
    browse: boolean;
    backup: boolean;
    restore: boolean;
    reason?: string;
  };
  limits: {
    manualLimit: number;
    automaticLimit: number;
    maxBytes: number;
    usedBytes: string;
  };
}
export interface DatabaseObject {
  schema: string;
  name: string;
  kind: string;
}
export interface DatabaseRows {
  columns: string[];
  rows: Record<string, unknown>[];
  page: number;
  hasMore: boolean;
}
