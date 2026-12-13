export interface PanelUpdateExecutorStatus {
  available: boolean;
  reason:
    | "READY"
    | "EXECUTOR_NOT_CONFIGURED"
    | "EXECUTOR_OFFLINE"
    | "EXECUTOR_INVALID"
    | "UPDATE_RECOVERY_REQUIRED"
    | "DEVELOPMENT";
  mode?: "docker" | "native";
  busy?: boolean;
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
export interface PanelUpdateInstallation {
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
