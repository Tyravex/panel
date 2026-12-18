import type {
  NotificationCategory,
  NotificationChannel,
  NotificationSeverity,
} from "./notification.types";

/** Registry entries describe trusted producers; administrators configure policy, never executable conditions. */
export const SYSTEM_ALERT_EVENTS = [
  "nodeOffline",
  "diskLow",
  "certificateExpiring",
  "backupStorageLow",
  "jobFailed",
  "backupFailed",
  "smtpFailed",
] as const;
export type SystemAlertEvent = (typeof SYSTEM_ALERT_EVENTS)[number];
export interface AlertRecipientSelector {
  roleIds: string[];
  userIds: number[];
  permissions: string[];
  groupIds: string[];
  excludedUserIds: number[];
}
export const emptyAlertRecipients = (): AlertRecipientSelector => ({
  roleIds: [],
  userIds: [],
  permissions: [],
  groupIds: [],
  excludedUserIds: [],
});
export interface AlertRecipientGroup {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  recipients: Omit<AlertRecipientSelector, "groupIds">;
}
export type AlertChannelMatrix = Partial<
  Record<
    NotificationSeverity,
    Partial<Record<NotificationChannel, "inherit" | "on" | "off">>
  >
>;
export interface AlertEscalationStep {
  id: string;
  afterMinutes: number;
  onlyUnacknowledged: boolean;
  severity: NotificationSeverity;
  recipients: AlertRecipientSelector;
}
export interface AlertRulePolicy {
  event: SystemAlertEvent;
  enabled: boolean;
  severity: NotificationSeverity;
  recipientMode: "inherit" | "extend" | "replace";
  recipients: AlertRecipientSelector;
  mandatoryRecipients: AlertRecipientSelector;
  channels: AlertChannelMatrix;
  repeatMinutes: number | null;
  notifyRecovery: boolean;
  escalation: AlertEscalationStep[];
}
export interface AlertSilence {
  id: string;
  category: NotificationCategory | null;
  event: SystemAlertEvent | null;
  resourceId: string | null;
  startsAt: string;
  endsAt: string;
  reason: string;
}
export interface AlertManagementConfiguration {
  schemaVersion: 1;
  defaultRecipients: AlertRecipientSelector | null;
  groups: AlertRecipientGroup[];
  rules: AlertRulePolicy[];
  silences: AlertSilence[];
  silenceExpectedMaintenance: boolean;
  channels: AlertChannelMatrix;
  retention?: {
    notificationDays: number;
    incidentDays: number;
    deliveryDays: number;
  };
}
export const defaultAlertManagement = (): AlertManagementConfiguration => ({
  schemaVersion: 1,
  defaultRecipients: null,
  groups: [],
  rules: [],
  silences: [],
  silenceExpectedMaintenance: false,
  channels: {},
  retention: { notificationDays: 0, incidentDays: 0, deliveryDays: 0 },
});
export interface AlertRecipientCandidate {
  id: number;
  active: boolean;
  roleIds: string[];
  permissions: string[];
}
export interface AlertRecipientDecision {
  selected: boolean;
  mandatory: boolean;
  reason:
    | "selected"
    | "mandatory"
    | "inactive"
    | "permission"
    | "excluded"
    | "notSelected"
    | "ruleDisabled"
    | "silenced";
}
export interface AlertIncidentRecord {
  id: string;
  event: string;
  resourceId: string;
  resourceName: string;
  active: boolean;
  openedAt: string;
  lastObservedAt: string;
  occurrenceCount: number;
  recoveredAt: string | null;
  acknowledgedById: number | null;
  acknowledgedAt: string | null;
  acknowledgementNote: string | null;
  acknowledgementVersion: number;
  escalatedSeverity: string | null;
}
export interface AlertManagementState {
  configurationVersion: number;
  activeIncidents: number;
  incidents: AlertIncidentRecord[];
  deliveryErrorsLastDay: number;
  historyLimit: number;
  events: SystemAlertEvent[];
}
export interface AlertRecipientDirectory {
  roles: {
    id: string;
    name: string;
    permissions: { name: string }[];
    _count: { users: number };
  }[];
  users: { id: number; username: string; roles: { roleId: string }[] }[];
  permissions: string[];
  canReadUsers: boolean;
  canReadRoles: boolean;
  userLimit: number;
  roleLimit: number;
}
export interface AlertSimulationResult {
  event: string;
  enabled: boolean;
  matched: boolean;
  selected: number;
  limited: boolean;
  limit: number;
  persisted: false;
  results: (AlertRecipientDecision & {
    userId: number;
    username?: string;
    delivery?: {
      channels: Record<NotificationChannel, boolean>;
      silenced: boolean;
      quiet: boolean;
      maintenance: boolean;
    };
  })[];
}
