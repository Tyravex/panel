import {
  emptyAlertRecipients,
  type AlertSettings,
  type AlertRulePolicy,
  type SystemAlertEvent,
} from "@shared/types";
export const alertEventField = {
  nodeOffline: "offlineMinutes",
  jobFailed: "jobFailures",
  backupFailed: "backupFailures",
  smtpFailed: "smtpFailures",
  diskLow: "minFreeDiskPercent",
  certificateExpiring: "certificateWarningDays",
  backupStorageLow: "backupStorageWarningPercent",
} as const;
export function alertRuleDefaults(
  event: SystemAlertEvent,
  settings: AlertSettings,
): AlertRulePolicy {
  return {
    event,
    enabled:
      event === "jobFailed"
        ? settings.jobFailures
        : event === "backupFailed"
          ? settings.backupFailures
          : event === "smtpFailed"
            ? settings.smtpFailures
            : true,
    severity: ["diskLow", "certificateExpiring", "backupStorageLow"].includes(
      event,
    )
      ? "warning"
      : "error",
    recipientMode: "inherit",
    recipients: emptyAlertRecipients(),
    mandatoryRecipients: emptyAlertRecipients(),
    channels: {},
    repeatMinutes: settings.repeatIntervalMinutes ?? 60,
    notifyRecovery: settings.notifyRecovery ?? true,
    escalation: [],
  };
}
