import {
  DEFAULT_PANEL_UPDATE_SETTINGS,
  type PanelUpdateSettings,
} from "../panel-updates/settings";
import type { AlertManagementConfiguration } from "../notifications/alert-management.types";

export type ConfigurationSection =
  | "updates"
  | "maintenance"
  | "security"
  | "mail"
  | "backups"
  | "alerts"
  | "operations"
  | "resources";
export interface MaintenanceSettings {
  mode: "off" | "banner" | "read-only" | "restricted";
  messagePl: string;
  messageEn: string;
  startsAt: string | null;
  endsAt: string | null;
  pauseInstallations: boolean;
  pauseUpdates: boolean;
  pauseSchedules: boolean;
}
export interface SecuritySettings {
  loginIpLimit: number;
  loginAccountLimit: number;
  loginWindowMinutes: number;
  maxIdleMinutes: number | null;
  maxConcurrentSessions: number | null;
  absoluteLifetimeHours: number;
  requireVerifiedEmailForInstall: boolean;
  mfaEnabled: boolean;
  requireAdminMfa: boolean;
  mfaGraceHours: number;
  mfaRequiredSince: string | null;
}
export interface MailSettings {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  from: string;
}
export interface BackupSettings {
  enabled: boolean;
  hourUtc: number;
  retentionCount: number;
  manualRetentionCount: number;
  storageLimitMb: number | null;
  includeAssets: boolean;
}
export interface AlertSettings {
  enabled: boolean;
  offlineMinutes: number;
  jobFailures: boolean;
  backupFailures: boolean;
  smtpFailures: boolean;
  minFreeDiskPercent: number;
  certificateWarningDays: number;
  backupStorageWarningPercent: number;
  recipientPermissions?: AlertRecipientPermission[];
  repeatIntervalMinutes?: number;
  notifyRecovery?: boolean;
  management?: AlertManagementConfiguration | null;
}
export const ALERT_RECIPIENT_PERMISSIONS = [
  "system:read",
  "node:read",
  "backup:read",
  "mail:read",
] as const;
export type AlertRecipientPermission =
  (typeof ALERT_RECIPIENT_PERMISSIONS)[number];
export interface ResourcePreset {
  id: string;
  name: string;
  memoryMb: number;
  cpuPercent: number;
  diskMb: number;
}
export interface OperationHistorySettings {
  historyRetentionDays: number;
}
export interface ResourcePresetSettings {
  presets: ResourcePreset[];
}
export interface ConfigurationValues {
  updates: PanelUpdateSettings;
  maintenance: MaintenanceSettings;
  security: SecuritySettings;
  mail: MailSettings;
  backups: BackupSettings;
  alerts: AlertSettings;
  operations: OperationHistorySettings;
  resources: ResourcePresetSettings;
}
export interface ConfigurationRecord<
  K extends ConfigurationSection = ConfigurationSection,
> {
  section: K;
  value: ConfigurationValues[K];
  version: number;
  updatedAt: string | null;
}
export interface ConfigurationChange {
  field: string;
  before: unknown;
  after: unknown;
}
export interface ConfigurationPreview {
  section: ConfigurationSection;
  version: number;
  changes: ConfigurationChange[];
  impact: { activeJobs: number; queuedJobs: number; runningSchedules: number };
}
export interface ConfigurationRevision {
  id: string;
  section: string;
  version: number;
  value: unknown;
  actorName: string;
  createdAt: string;
}
export interface ConfigurationExport {
  format: "tyravex.settings.v1";
  exportedAt: string;
  sections: Partial<ConfigurationValues>;
}
export const CONFIGURATION_PERMISSIONS: Record<
  ConfigurationSection,
  { read: string; manage: string }
> = {
  updates: { read: "settings:read", manage: "settings:manage" },
  maintenance: { read: "maintenance:read", manage: "maintenance:manage" },
  security: { read: "security:read", manage: "security:manage" },
  mail: { read: "mail:read", manage: "mail:manage" },
  backups: { read: "backup:read", manage: "backup:manage" },
  alerts: { read: "system:read", manage: "system:manage" },
  operations: { read: "system:read", manage: "system:manage" },
  resources: { read: "system:read", manage: "system:manage" },
};
export const DEFAULT_CONFIGURATION: ConfigurationValues = {
  updates: structuredClone(DEFAULT_PANEL_UPDATE_SETTINGS),
  maintenance: {
    mode: "off",
    messagePl: "",
    messageEn: "",
    startsAt: null,
    endsAt: null,
    pauseInstallations: true,
    pauseUpdates: true,
    pauseSchedules: false,
  },
  security: {
    loginIpLimit: 30,
    loginAccountLimit: 10,
    loginWindowMinutes: 15,
    maxIdleMinutes: null,
    maxConcurrentSessions: null,
    absoluteLifetimeHours: 168,
    requireVerifiedEmailForInstall: false,
    mfaEnabled: false,
    requireAdminMfa: false,
    mfaGraceHours: 24,
    mfaRequiredSince: null,
  },
  mail: {
    enabled: false,
    host: "",
    port: 587,
    secure: false,
    username: "",
    from: "",
  },
  backups: {
    enabled: false,
    hourUtc: 2,
    retentionCount: 7,
    manualRetentionCount: 5,
    storageLimitMb: null,
    includeAssets: true,
  },
  alerts: {
    enabled: false,
    offlineMinutes: 5,
    jobFailures: true,
    backupFailures: true,
    smtpFailures: true,
    minFreeDiskPercent: 10,
    certificateWarningDays: 14,
    backupStorageWarningPercent: 90,
    recipientPermissions: ["system:read"],
    repeatIntervalMinutes: 60,
    management: null,
    notifyRecovery: true,
  },
  operations: { historyRetentionDays: 0 },
  resources: { presets: [] },
};
