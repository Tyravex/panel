export interface BackupReadiness {
  keyReady: boolean;
  toolSource: string | null;
  ready: boolean;
  maxBytes: number;
}
export interface MailReadiness {
  enabled: boolean;
  credentialsReady: boolean;
  publicUrlReady: boolean;
  ready: boolean;
}
export interface SystemTaskSummary {
  id: string;
  kind: string;
  source?: "manual" | "automatic";
  status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED";
  result: {
    bytes?: number;
    sha256?: string;
    deleted?: boolean;
    verified?: boolean;
    delivered?: boolean;
  } | null;
  errorCode: string | null;
  createdAt: string;
  finishedAt: string | null;
}
export const SYSTEM_OPERATION_KINDS = [
  "PANEL_BACKUP",
  "BACKUP_VERIFY",
  "ACCOUNT_RECOVERY",
  "EMAIL_VERIFY",
  "MAIL_TEST",
  "SYSTEM_ALERT",
  "NOTIFICATION_EMAIL",
] as const;
export const SYSTEM_OPERATION_STATUSES = [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
] as const;
export const SYSTEM_OPERATIONS_PAGE_SIZE = 25;
export type SystemOperationKind = (typeof SYSTEM_OPERATION_KINDS)[number];
export type SystemOperationStatus = (typeof SYSTEM_OPERATION_STATUSES)[number];
export interface SystemOperationHistoryQuery {
  kind?: SystemOperationKind | "all";
  status?: SystemOperationStatus | "all";
  page?: number;
}
/** Payloads, recipient addresses, worker internals and backup paths never enter operation history. */
export interface SystemOperationHistory {
  items: SystemTaskSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  allowedKinds: SystemOperationKind[];
}
export interface SystemAlertTestInput {
  confirmationPassword: string;
  severity?: import("../notifications/notification.types").NotificationSeverity;
  channel?: import("../notifications/notification.types").NotificationChannel;
  category?: import("../notifications/notification.types").NotificationCategory;
}
export interface SystemAlertTestResult {
  id: string;
  status: SystemOperationStatus;
}
export interface SystemMailConnectionTestInput {
  confirmationPassword: string;
}
export interface SystemMailConnectionTestResult {
  verified: true;
}
export interface BackupStorageUsage {
  usedBytes: number;
  limitBytes: number | null;
  manualCount: number;
  automaticCount: number;
  manualLimit: number;
  automaticLimit: number;
}
export interface SystemDiagnostics {
  measuredAt: string;
  health: { database: { status: string }; cache: { status: string } };
  process: {
    nodeVersion: string;
    uptimeSeconds: number;
    memoryBytes: number;
    production: boolean;
  };
  disk: { availableBytes: string; totalBytes: string } | null;
  prerequisites: {
    securityKeyReady: boolean;
    agentCertificateExpiresAt: string | null;
    publicUrlConfigured: boolean;
    loginProtectionReady: boolean;
  };
  backups: BackupReadiness;
  mail: MailReadiness;
  nodes: {
    total: number;
    items: {
      id: string;
      name: string;
      connected: boolean;
      capabilities: string[];
      compatibility: Record<string, { supported: boolean; missing: string[] }>;
    }[];
  };
  plugins: { id: string; version: string; status: string }[];
  queue: { status: string; _count: { _all: number } }[];
}
