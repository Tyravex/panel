import {
  NOTIFICATION_AUDIENCES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SEVERITIES,
  type NotificationMetadata,
} from "./notification.types";

const base = (): NotificationMetadata => ({
  audience: "PERSONAL",
  category: "GENERAL",
  severity: "info",
  resourceType: null,
  resourceId: null,
  resourceName: null,
  eventKey: null,
});
const text = (value: unknown, max: number): string | null =>
  typeof value === "string" &&
  value.length <= max &&
  value.length > 0 &&
  !/[\u0000-\u001f]/.test(value)
    ? value
    : null;
const identifier = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(value)
    ? value
    : null;
export const ADMIN_NOTIFICATION_EVENT_PERMISSIONS: Readonly<
  Record<string, string>
> = {
  nodeOffline: "node:read",
  agentUpdateAvailable: "node:read",
  certificateExpiring: "node:read",
  backupFailed: "backup:read",
  backupStorageLow: "backup:read",
  smtpFailed: "mail:read",
  jobFailed: "service:read:any",
};
export function systemAlertRequiredPermission(event: unknown): string {
  return typeof event === "string" &&
    Object.prototype.hasOwnProperty.call(
      ADMIN_NOTIFICATION_EVENT_PERMISSIONS,
      event,
    )
    ? ADMIN_NOTIFICATION_EVENT_PERMISSIONS[event]
    : "system:read";
}
export const ADMIN_NOTIFICATION_PERMISSIONS = [
  "system:read",
  "node:read",
  "backup:read",
  "mail:read",
  "service:read:any",
] as const;
export function canReadAdminNotifications(
  permissions: readonly string[] | undefined,
): boolean {
  return !!permissions?.some((permission) =>
    (ADMIN_NOTIFICATION_PERMISSIONS as readonly string[]).includes(permission),
  );
}
export function canReadNotification(
  metadata: NotificationMetadata,
  permissions: readonly string[] | undefined,
): boolean {
  if (metadata.audience !== "ADMIN") return true;
  const required = metadata.eventKey
    ? systemAlertRequiredPermission(metadata.eventKey)
    : metadata.resourceType === "NODE"
      ? "node:read"
      : metadata.resourceType === "MAIL"
        ? "mail:read"
        : metadata.category === "BACKUP" ||
            metadata.resourceType === "PANEL_BACKUP"
          ? "backup:read"
          : "system:read";
  return permissions?.includes(required) === true;
}
/** Only known structured event families affect routing; recipient roles never determine audience. */
export function inferNotificationMetadata(
  content: string,
): NotificationMetadata {
  const result = base();
  if (typeof content !== "string" || content.length > 10000) return result;
  const match =
    /^tyravex:(system|schedule|runtime|support|update|security|account):v1:(.*)$/.exec(
      content,
    );
  if (match)
    try {
      const value: unknown = JSON.parse(match[2]);
      if (!value || typeof value !== "object" || Array.isArray(value))
        return result;
      const row = value as Record<string, unknown>;
      result.eventKey = identifier(row.event ?? row.kind ?? row.status);
      result.resourceId = identifier(row.resourceId ?? row.serviceId);
      result.resourceName = text(row.resourceName ?? row.serviceName, 200);
      if (match[1] === "system") {
        result.audience = "ADMIN";
        result.severity =
          row.severity === "success"
            ? "success"
            : row.severity === "warning"
              ? "warning"
              : row.event === "SYSTEM_ALERT_TEST"
                ? "info"
                : "error";
        const required = systemAlertRequiredPermission(row.event);
        result.category =
          required === "node:read"
            ? "INFRASTRUCTURE"
            : required === "backup:read"
              ? "BACKUP"
              : required === "service:read:any"
                ? "SERVICE"
                : "GENERAL";
        result.resourceType =
          required === "node:read"
            ? "NODE"
            : required === "backup:read"
              ? "PANEL_BACKUP"
              : required === "mail:read"
                ? "MAIL"
                : required === "service:read:any"
                  ? "SERVICE"
                  : "SYSTEM";
      } else if (match[1] === "schedule" || match[1] === "runtime") {
        result.category = row.action === "BACKUP" ? "BACKUP" : "SERVICE";
        result.resourceType = "SERVICE";
        result.severity = [
          "FAILED",
          "CRASHED",
          "OOM_KILLED",
          "START_FAILED",
          "RESTART_EXHAUSTED",
        ].includes(String(row.status ?? row.kind))
          ? "error"
          : ["SKIPPED", "UNKNOWN", "RESTART_BLOCKED"].includes(
                String(row.status ?? row.kind),
              )
            ? "warning"
            : row.status === "COMPLETED"
              ? "success"
              : "info";
      } else if (match[1] === "support") {
        result.category = "PLUGIN";
        result.resourceType = "SERVICE";
      } else if (match[1] === "update") {
        result.audience = "ADMIN";
        result.category = "UPDATE";
        result.resourceType = "SYSTEM";
      } else {
        result.category = match[1] === "security" ? "SECURITY" : "ACCOUNT";
        result.resourceType = "ACCOUNT";
      }
      if (
        (NOTIFICATION_SEVERITIES as readonly unknown[]).includes(row.severity)
      )
        result.severity = row.severity as NotificationMetadata["severity"];
      return result;
    } catch {
      return result;
    }
  const legacy =
    /^Service schedule (RESTART|STOP|BACKUP): (COMPLETED|FAILED|SKIPPED|UNKNOWN) \(([A-Za-z0-9_-]{1,64})\)\.$/.exec(
      content,
    );
  if (legacy)
    return {
      ...result,
      category: legacy[1] === "BACKUP" ? "BACKUP" : "SERVICE",
      resourceType: "SERVICE",
      resourceId: legacy[3],
      eventKey: legacy[2],
      severity:
        legacy[2] === "COMPLETED"
          ? "success"
          : legacy[2] === "FAILED"
            ? "error"
            : "warning",
    };
  const install =
    /^Installation requested for service ([A-Za-z0-9_-]{1,64})\. Waiting for execution\.$/.exec(
      content,
    );
  return install
    ? {
        ...result,
        category: "SERVICE",
        resourceType: "SERVICE",
        resourceId: install[1],
      }
    : result;
}
export function normalizeNotificationMetadata(
  record: unknown,
): NotificationMetadata {
  if (!record || typeof record !== "object" || Array.isArray(record))
    return base();
  const row = record as Record<string, unknown>;
  const inferred = inferNotificationMetadata(
    typeof row.content === "string" ? row.content : "",
  );
  return {
    // Additive database defaults on legacy/direct writes must not downgrade trusted admin events.
    audience:
      inferred.audience === "ADMIN"
        ? "ADMIN"
        : (NOTIFICATION_AUDIENCES as readonly unknown[]).includes(row.audience)
          ? (row.audience as NotificationMetadata["audience"])
          : inferred.audience,
    category:
      row.category !== "GENERAL" &&
      (NOTIFICATION_CATEGORIES as readonly unknown[]).includes(row.category)
        ? (row.category as NotificationMetadata["category"])
        : inferred.category,
    severity:
      row.severity !== "info" &&
      (NOTIFICATION_SEVERITIES as readonly unknown[]).includes(row.severity)
        ? (row.severity as NotificationMetadata["severity"])
        : inferred.severity,
    resourceType: identifier(row.resourceType) ?? inferred.resourceType,
    resourceId: identifier(row.resourceId) ?? inferred.resourceId,
    resourceName: text(row.resourceName, 200) ?? inferred.resourceName,
    eventKey: identifier(row.eventKey) ?? inferred.eventKey,
  };
}

export const canReadAdministrativeNotifications = canReadAdminNotifications;
export const canReadNotificationMetadata = canReadNotification;
