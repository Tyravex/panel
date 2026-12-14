import type { PanelUpdateProgress } from "./progress";
export interface PanelUpdateExecutorStatus {
  available: boolean;
  reason:
    | "READY"
    | "EXECUTOR_NOT_CONFIGURED"
    | "EXECUTOR_OFFLINE"
    | "EXECUTOR_INVALID"
    | "UPDATE_RECOVERY_REQUIRED"
    | "EXECUTOR_WAITING_DOCKER"
    | "EXECUTOR_STORAGE_UNAVAILABLE"
    | "EXECUTOR_NODE_UNSUPPORTED"
    | "DEVELOPMENT";
  mode?: "docker" | "native";
  busy?: boolean;
  lastContact?: string;
  managed?: boolean;
  retryAt?: string;
}
export interface PanelUpdatePlan {
  id: string;
  planHash: string;
  version: string;
  commit: string;
  sha256: string;
  previousVersion: string;
  previousCommit: string;
  pendingMigrations: { name: string; sha256: string }[];
  rollbackCompatible: boolean;
  expiresAt: number;
}
export type PanelUpdateOperation = "PLAN" | "DOWNLOAD" | "INSTALL";
export interface PanelUpdateInstallation extends PanelUpdateProgress {
  id: string;
  operation: PanelUpdateOperation;
  version: string;
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "UNKNOWN";
  phase: string;
  progress: number;
  error: string | null;
  backupId?: string | null;
  plan: PanelUpdatePlan | null;
  createdAt: string;
  finishedAt: string | null;
}
