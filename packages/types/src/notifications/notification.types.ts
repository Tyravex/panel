export const NOTIFICATION_AUDIENCES = ["PERSONAL", "ADMIN"] as const;
export const NOTIFICATION_CATEGORIES = [
  "ACCOUNT",
  "SERVICE",
  "INFRASTRUCTURE",
  "BACKUP",
  "UPDATE",
  "SECURITY",
  "PLUGIN",
  "GENERAL",
] as const;
export const NOTIFICATION_SEVERITIES = [
  "info",
  "success",
  "warning",
  "error",
  "critical",
] as const;
export const NOTIFICATION_CHANNELS = [
  "panel",
  "toast",
  "email",
  "discord",
  "sound",
] as const;
export type NotificationAudience = (typeof NOTIFICATION_AUDIENCES)[number];
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];
export const NOTIFICATION_SOUND_TONES = [
  "soft",
  "chime",
  "pulse",
  "ping",
  "bell",
  "sparkle",
  "digital",
  "droplet",
  "marimba",
] as const;
export interface NotificationSoundSettings {
  tone: (typeof NOTIFICATION_SOUND_TONES)[number];
  volume: number;
}
export interface NotificationQuietHours {
  enabled: boolean;
  start: string;
  end: string;
  /** ISO weekdays of the beginning of each interval: Monday=1, Sunday=7. */
  days: number[];
  timeZone: string;
}
export interface NotificationPresentationOptions {
  hideContent: boolean;
  hideServiceName?: boolean;
  hideTechnicalDetails?: boolean;
  sound: NotificationSoundSettings;
  quietHours: NotificationQuietHours;
}
export interface NotificationMetadata {
  audience: NotificationAudience;
  category: NotificationCategory;
  severity: NotificationSeverity;
  resourceType: string | null;
  resourceId: string | null;
  resourceName: string | null;
  eventKey: string | null;
}
export interface NotificationRecord {
  id: number;
  content: string;
  read: boolean;
  isTest?: boolean;
  testChannel?: NotificationChannel | null;
  createdAt: string;
  audience?: NotificationAudience;
  category?: NotificationCategory;
  severity?: NotificationSeverity;
  resourceType?: string | null;
  resourceId?: string | null;
  resourceName?: string | null;
  eventKey?: string | null;
  occurrences?: number;
  lastOccurredAt?: string;
  resolvedAt?: string | null;
  relatedNotificationId?: number | null;
  incidentId?: string | null;
  incident?: NotificationIncidentState | null;
  deliveryRevision?: number;
  reminderCount?: number;
  supersededById?: number | null;
  delivery?: {
    panel: boolean;
    toast: boolean;
    sound: boolean;
    options?: NotificationPresentationOptions;
  };
}
export interface NotificationIncidentState {
  id: string;
  active: boolean;
  acknowledgedById: number | null;
  acknowledgedAt: string | null;
  acknowledgementNote: string | null;
  acknowledgementVersion: number;
}
export interface NotificationHistoryResponse {
  items: NotificationRecord[];
  nextCursor: number | null;
}
/** Counts cover persisted, authorized unread records, never the limited inbox page. */
export interface NotificationSummary {
  personal: { unread: number };
  administrative: {
    unread: number;
    criticalUnread: number;
    errorUnread: number;
    importantUnread: number;
  } | null;
}
export interface NotificationPreferencePatch {
  showSuccess?: boolean;
  categories?: Partial<Record<NotificationCategory, boolean>>;
  channels?: Partial<Record<NotificationChannel, boolean>>;
  severities?: Partial<Record<NotificationSeverity, boolean>>;
  hideContent?: boolean;
  hideServiceName?: boolean;
  hideTechnicalDetails?: boolean;
  categoryOverrides?: Partial<
    Record<NotificationCategory, NotificationCategoryOverride>
  >;
  sound?: Partial<NotificationSoundSettings>;
  quietHours?: Partial<NotificationQuietHours>;
  expectedVersion?: number;
}
export interface NotificationPreferences {
  showSuccess: boolean;
  categories?: Record<NotificationCategory, boolean>;
  channels?: Record<NotificationChannel, boolean>;
  version?: number;
  capabilities?: { emailReady: boolean; discordReady: boolean };
  severities?: Record<NotificationSeverity, boolean>;
  hideContent?: boolean;
  hideServiceName?: boolean;
  hideTechnicalDetails?: boolean;
  categoryOverrides?: Partial<
    Record<NotificationCategory, NotificationCategoryOverride>
  >;
  sound?: NotificationSoundSettings;
  quietHours?: NotificationQuietHours;
}
export interface ResolvedNotificationPreferences extends NotificationPreferences {
  categories: Record<NotificationCategory, boolean>;
  channels: Record<NotificationChannel, boolean>;
  version: number;
  capabilities: { emailReady: boolean; discordReady: boolean };
  severities: Record<NotificationSeverity, boolean>;
  hideContent: boolean;
  hideServiceName: boolean;
  hideTechnicalDetails: boolean;
  categoryOverrides: Partial<
    Record<NotificationCategory, NotificationCategoryOverride>
  >;
  sound: NotificationSoundSettings;
  quietHours: NotificationQuietHours;
}
export interface NotificationCategoryOverride {
  channels?: Partial<Record<NotificationChannel, boolean>>;
  severities?: Partial<Record<NotificationSeverity, boolean>>;
}
export interface ServiceNotificationPreferences {
  serviceId: string;
  inherit: boolean;
  preferences: NotificationPreferencePatch | null;
  resolved: ResolvedNotificationPreferences;
  version: number;
}
export interface ServiceNotificationPreferencePatch extends NotificationPreferencePatch {
  inherit?: boolean;
}
export interface NotificationCreateOptions extends Partial<NotificationMetadata> {
  isTest?: boolean;
  testChannel?: NotificationChannel;
  relatedNotificationId?: number | null;
  resolvedAt?: Date | null;
  dedupeKey?: string;
  dedupeWindowMs?: number;
  /** A continuous incident survives cooldown windows; retries use a monotonic source revision. */
  incidentId?: string;
  sourceRevision?: number;
  dedupeBehavior?: "incident" | "event" | "occurrence";
}
