import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_SEVERITIES,
} from "./notification.types";
import {
  SYSTEM_ALERT_EVENTS,
  type AlertManagementConfiguration,
} from "./alert-management.types";

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));
const list = (
  value: unknown,
  maximum: number,
  valid: (item: unknown) => boolean,
) =>
  Array.isArray(value) &&
  value.length <= maximum &&
  value.every(valid) &&
  new Set(value.map((item) => JSON.stringify(item))).size === value.length;
const id = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z0-9._:-]{1,100}$/.test(value);
const integer = (value: unknown, min: number, max: number) =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= min &&
  value <= max;
const text = (value: unknown, max: number) =>
  typeof value === "string" &&
  value.length <= max &&
  !/[\u0000-\u001f]/.test(value);
const timestamp = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);
function recipients(value: unknown, groups = true): boolean {
  return (
    object(value) &&
    keys(value, [
      "roleIds",
      "userIds",
      "permissions",
      "excludedUserIds",
      ...(groups ? ["groupIds"] : []),
    ]) &&
    list(value.roleIds, 100, id) &&
    list(value.userIds, 200, (item) => integer(item, 1, 2147483647)) &&
    list(value.excludedUserIds, 200, (item) => integer(item, 1, 2147483647)) &&
    list(
      value.permissions,
      100,
      (item) =>
        typeof item === "string" &&
        /^[a-zA-Z0-9_.-]+(?::[a-zA-Z0-9_.-]+)+$/.test(item) &&
        item.length <= 100,
    ) &&
    (!groups || list(value.groupIds, 50, id))
  );
}
function matrix(value: unknown): boolean {
  return (
    object(value) &&
    keys(value, NOTIFICATION_SEVERITIES) &&
    Object.values(value).every(
      (row) =>
        object(row) &&
        keys(row, NOTIFICATION_CHANNELS) &&
        Object.values(row).every((item) =>
          ["inherit", "on", "off"].includes(String(item)),
        ),
    )
  );
}
/** Reject unbounded/unknown data before any reference lookup or configuration revision is written. */
export function validateAlertManagement(
  value: unknown,
): asserts value is AlertManagementConfiguration {
  const invalid = () => {
    throw new Error("INVALID_ALERT_MANAGEMENT");
  };
  if (
    !object(value) ||
    !keys(value, [
      "schemaVersion",
      "defaultRecipients",
      "groups",
      "rules",
      "silences",
      "silenceExpectedMaintenance",
      "channels",
      "retention",
    ]) ||
    value.schemaVersion !== 1 ||
    typeof value.silenceExpectedMaintenance !== "boolean" ||
    !matrix(value.channels) ||
    (value.retention !== undefined &&
      (!object(value.retention) ||
        !keys(value.retention, [
          "notificationDays",
          "incidentDays",
          "deliveryDays",
        ]) ||
        !["notificationDays", "incidentDays", "deliveryDays"].every((key) =>
          integer((value.retention as Record<string, unknown>)[key], 0, 3650),
        ))) ||
    (value.defaultRecipients !== null &&
      !recipients(value.defaultRecipients)) ||
    !list(
      value.groups,
      50,
      (item) =>
        object(item) &&
        keys(item, ["id", "name", "description", "enabled", "recipients"]) &&
        id(item.id) &&
        text(item.name, 100) &&
        String(item.name).trim().length > 0 &&
        text(item.description, 500) &&
        typeof item.enabled === "boolean" &&
        recipients(item.recipients, false),
    ) ||
    !list(
      value.rules,
      SYSTEM_ALERT_EVENTS.length,
      (item) =>
        object(item) &&
        keys(item, [
          "event",
          "enabled",
          "severity",
          "recipientMode",
          "recipients",
          "mandatoryRecipients",
          "channels",
          "repeatMinutes",
          "notifyRecovery",
          "escalation",
        ]) &&
        SYSTEM_ALERT_EVENTS.includes(item.event as never) &&
        typeof item.enabled === "boolean" &&
        NOTIFICATION_SEVERITIES.includes(item.severity as never) &&
        ["inherit", "extend", "replace"].includes(String(item.recipientMode)) &&
        recipients(item.recipients) &&
        recipients(item.mandatoryRecipients) &&
        matrix(item.channels) &&
        (item.repeatMinutes === null || integer(item.repeatMinutes, 5, 1440)) &&
        typeof item.notifyRecovery === "boolean" &&
        list(
          item.escalation,
          5,
          (step) =>
            object(step) &&
            keys(step, [
              "id",
              "afterMinutes",
              "onlyUnacknowledged",
              "severity",
              "recipients",
            ]) &&
            id(step.id) &&
            integer(step.afterMinutes, 1, 10080) &&
            typeof step.onlyUnacknowledged === "boolean" &&
            ["warning", "error", "critical"].includes(String(step.severity)) &&
            recipients(step.recipients),
        ),
    ) ||
    !list(
      value.silences,
      100,
      (item) =>
        object(item) &&
        keys(item, [
          "id",
          "category",
          "event",
          "resourceId",
          "startsAt",
          "endsAt",
          "reason",
        ]) &&
        id(item.id) &&
        (item.category === null ||
          NOTIFICATION_CATEGORIES.includes(item.category as never)) &&
        (item.event === null ||
          SYSTEM_ALERT_EVENTS.includes(item.event as never)) &&
        (item.resourceId === null || id(item.resourceId)) &&
        text(item.reason, 500) &&
        String(item.reason).trim().length > 0 &&
        timestamp(item.startsAt) &&
        timestamp(item.endsAt) &&
        Date.parse(item.startsAt) < Date.parse(item.endsAt) &&
        Date.parse(item.endsAt) - Date.parse(item.startsAt) <= 90 * 86400000,
    )
  )
    invalid();
  const typed = value as unknown as AlertManagementConfiguration;
  for (const [items, field] of [
    [typed.groups, "id"],
    [typed.rules, "event"],
    [typed.silences, "id"],
  ] as const)
    if (
      new Set(
        items.map(
          (item) => (item as unknown as Record<string, unknown>)[field],
        ),
      ).size !== items.length
    )
      invalid();
  const groups = new Set(typed.groups.map((group) => group.id));
  // Step identities persist across worker restarts and must not alias another step.
  for (const rule of typed.rules)
    if (
      new Set(rule.escalation.map((step) => step.id)).size !==
      rule.escalation.length
    )
      invalid();
  for (const selector of [
    typed.defaultRecipients,
    ...typed.rules.flatMap((rule) => [
      rule.recipients,
      rule.mandatoryRecipients,
      ...rule.escalation.map((step) => step.recipients),
    ]),
  ])
    if (selector?.groupIds.some((group) => !groups.has(group))) invalid();
}
