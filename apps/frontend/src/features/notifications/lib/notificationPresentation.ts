import { getFrontendPlugins } from "@/features/plugins/sdk/registry";
import type { Notification } from "../model/notifications.store";
import { parseScheduleNotification } from "./scheduleNotification";
import { agentUpdatePath } from "@/features/nodes/agent/updates/config/navigation";
import {
  outcomeSeverity,
  type NotificationSeverity,
} from "./notificationStatus";

interface Presentation {
  reference?: string;
  namespace?: string;
  kind: "info" | "installation" | "invitation";
  titleKey: string;
  descriptionKey: string | null;
  href: string | null;
  severity: NotificationSeverity;
  serviceId?: string;
  serviceName?: string;
  scheduleName?: string;
  action?: string;
  status?: string;
  errorCode?: string | null;
}

export function notificationPresentation(
  notification: Notification,
): Presentation {
  const result = legacyNotificationPresentation(notification);
  return notification.severity && !result.namespace
    ? { ...result, severity: notification.severity }
    : result;
}

function legacyNotificationPresentation(
  notification: Notification,
): Presentation {
  if (
    notification.content.startsWith("tyravex:agent-update:v1:") &&
    notification.content.length < 1000
  ) {
    try {
      const event = JSON.parse(
        notification.content.slice("tyravex:agent-update:v1:".length),
      );
      if (
        typeof event.nodeId === "string" &&
        /^[A-Za-z0-9_-]{1,100}$/.test(event.nodeId)
      )
        return {
          kind: "info",
          titleKey: "adminNodes.updates.notificationTitle",
          descriptionKey: "adminNodes.updates.notificationDescription",
          namespace: "translation",
          severity: "info",
          href: agentUpdatePath(event.nodeId),
        };
    } catch {
      /* Invalid events use the escaped plain-text fallback. */
    }
  }
  if (
    notification.content.startsWith("tyravex:runtime:v1:") &&
    notification.content.length <= 2000
  ) {
    try {
      const event = JSON.parse(
        notification.content.slice("tyravex:runtime:v1:".length),
      );
      if (
        event &&
        typeof event.serviceId === "string" &&
        /^[A-Za-z0-9_-]{1,100}$/.test(event.serviceId) &&
        typeof event.serviceName === "string" &&
        event.serviceName.length <= 200 &&
        [
          "STARTED",
          "STOPPED",
          "CRASHED",
          "OOM_KILLED",
          "START_FAILED",
          "RESTART_SCHEDULED",
          "RESTARTED",
          "RESTART_EXHAUSTED",
          "RESTART_BLOCKED",
        ].includes(event.kind)
      ) {
        return {
          kind: "info",
          titleKey: "runtimeTitle",
          descriptionKey: `runtime_${event.kind}`,
          href: `/services/${encodeURIComponent(event.serviceId)}/operations`,
          severity: [
            "CRASHED",
            "OOM_KILLED",
            "START_FAILED",
            "RESTART_EXHAUSTED",
          ].includes(event.kind)
            ? "error"
            : event.kind === "RESTART_BLOCKED"
              ? "warning"
              : "info",
          serviceId: event.serviceId,
          serviceName: event.serviceName,
        };
      }
    } catch {
      /* Unknown runtime messages retain the plain-text fallback. */
    }
  }
  if (
    notification.content.startsWith("tyravex:system:v1:") &&
    notification.content.length < 2000
  ) {
    try {
      const value = JSON.parse(
        notification.content.slice("tyravex:system:v1:".length),
      );
      if (value?.event === "SYSTEM_ALERT_TEST" && value.test === true) {
        return {
          kind: "info",
          titleKey: "systemTestTitle",
          descriptionKey: "systemTestDescription",
          severity: "info",
          href: "/admin/operations?kind=SYSTEM_ALERT",
        };
      }
      if (
        [
          "nodeOffline",
          "jobFailed",
          "backupFailed",
          "diskLow",
          "certificateExpiring",
          "backupStorageLow",
          "smtpFailed",
        ].includes(value.event) &&
        typeof value.resourceId === "string" &&
        /^[A-Za-z0-9_-]{1,100}$/.test(value.resourceId) &&
        typeof value.resourceName === "string" &&
        value.resourceName.length <= 200
      ) {
        return {
          kind: "info",
          titleKey: "systemTitle",
          descriptionKey:
            value.transition === "RECOVERED"
              ? `center.recovered.${value.event}`
              : `system_${value.event}`,
          severity: "error",
          serviceId: value.resourceId,
          serviceName: value.resourceName,
          href:
            value.event === "nodeOffline"
              ? `/admin/nodes/${encodeURIComponent(value.resourceId)}`
              : value.event === "jobFailed"
                ? `/services/${encodeURIComponent(value.resourceId)}`
                : value.event === "smtpFailed"
                  ? "/admin/settings/system/mail"
                  : value.event === "certificateExpiring" ||
                      value.event === "diskLow"
                    ? "/admin/settings/system/diagnostics"
                    : "/admin/settings/system/backups",
        };
      }
    } catch {
      /* Unrecognized structured content falls back to plain text. */
    }
  }
  for (const plugin of getFrontendPlugins()) {
    try {
      const presentation = plugin.notification?.(notification.content);
      if (presentation) return presentation;
    } catch {
      /* Malformed plugin messages retain the plain-text fallback. */
    }
  }
  const structured = parseScheduleNotification(notification.content);
  if (structured)
    return {
      kind: "info",
      titleKey: "scheduleTitle",
      descriptionKey: `schedule_${structured.status}`,
      href: `/services/${encodeURIComponent(structured.serviceId)}/schedules/history?scheduleId=${encodeURIComponent(structured.scheduleId!)}`,
      severity: outcomeSeverity(structured.status),
      serviceId: structured.serviceId,
      serviceName: structured.serviceName,
      scheduleName: structured.scheduleName,
      action: structured.action,
      status: structured.status,
      errorCode: structured.errorCode,
    };
  const schedule =
    /^Service schedule (RESTART|STOP|BACKUP): (COMPLETED|FAILED|SKIPPED|UNKNOWN) \(([A-Za-z0-9_-]{1,64})\)\.$/.exec(
      notification.content,
    );
  if (schedule)
    return {
      kind: "info",
      titleKey: "scheduleTitle",
      descriptionKey: `schedule_${schedule[2]}`,
      href: `/services/${encodeURIComponent(schedule[3])}/schedules/history`,
      severity: outcomeSeverity(schedule[2]),
      serviceId: schedule[3],
      serviceName: schedule[3],
      action: schedule[1],
      status: schedule[2],
    };
  const installation =
    /^Installation requested for service ([A-Za-z0-9_-]{1,64})\. Waiting for execution\.$/.exec(
      notification.content,
    );
  if (installation)
    return {
      kind: "installation",
      titleKey: "installationTitle",
      descriptionKey: "installationDescription",
      href: `/services/${encodeURIComponent(installation[1])}`,
      severity: "info",
    };
  if (notification.content === "Zostałeś zaproszony do serwera")
    return {
      kind: "invitation",
      titleKey: "invitationTitle",
      descriptionKey: "invitationDescription",
      href: null,
      severity: "info",
    };
  return {
    kind: "info",
    titleKey: "systemTitle",
    descriptionKey: null,
    href: null,
    severity: "info",
  };
}

export function notificationDay(
  date: string,
  now: number,
): "today" | "yesterday" | "earlier" {
  const instant = new Date(date);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return instant.toDateString() === today.toDateString()
    ? "today"
    : instant.toDateString() === yesterday.toDateString()
      ? "yesterday"
      : "earlier";
}

export function notificationTime(date: string, language: string, now: number) {
  try {
    Intl.getCanonicalLocales(language);
  } catch {
    language = "en";
  }
  const instant = new Date(date);
  const elapsed = Math.max(0, Math.floor((now - instant.getTime()) / 1000));
  const relative = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  const full = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(instant);
  if (elapsed < 60) return { text: relative.format(0, "second"), full };
  if (elapsed < 3600)
    return { text: relative.format(-Math.floor(elapsed / 60), "minute"), full };
  if (elapsed < 86400)
    return { text: relative.format(-Math.floor(elapsed / 3600), "hour"), full };
  return {
    text: new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "short",
    }).format(instant),
    full,
  };
}
