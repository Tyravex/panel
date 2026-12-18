import type { Notification } from "../model/notifications.store";
import { notificationPresentation } from "./notificationPresentation";
import {
  notificationContext,
  notificationInstant,
} from "./notificationContext";
export type NotificationAudienceFilter = "all" | "personal" | "admin";

export interface NotificationFiltersValue {
  status: string;
  serviceId: string;
  q: string;
  audience?: NotificationAudienceFilter;
  category?: string;
  resourceType?: string;
  from?: string;
  to?: string;
  unreadOnly?: boolean;
}
export const emptyNotificationFilters: NotificationFiltersValue = {
  status: "all",
  serviceId: "",
  q: "",
  audience: "all",
  category: "",
  resourceType: "",
  from: "",
  to: "",
};
export function filterNotifications(
  items: Notification[],
  filters: NotificationFiltersValue,
) {
  return items.filter((item) => {
    const value = notificationPresentation(item);
    const context = notificationContext(item);
    const occurred = Date.parse(notificationInstant(item));
    const from = filters.from
      ? new Date(`${filters.from}T00:00:00`).getTime()
      : null;
    const to = filters.to
      ? new Date(`${filters.to}T23:59:59.999`).getTime()
      : null;
    return (
      (filters.status === "all" ||
        (filters.status === "unread"
          ? !item.read
          : filters.status === "important"
            ? !item.isTest && ["critical", "error"].includes(value.severity)
            : value.severity === filters.status)) &&
      (!filters.audience ||
        filters.audience === "all" ||
        context.audience ===
          (filters.audience === "admin" ? "ADMIN" : "PERSONAL")) &&
      (!filters.category || context.category === filters.category) &&
      (!filters.resourceType ||
        context.resourceType === filters.resourceType) &&
      (from === null || occurred >= from) &&
      (to === null || occurred <= to) &&
      (!filters.serviceId ||
        (context.resourceType === "SERVICE"
          ? context.resourceId
          : value.serviceId) === filters.serviceId) &&
      (!filters.q.trim() ||
        [
          item.content,
          value.serviceName,
          value.scheduleName,
          value.serviceId,
          context.resourceName,
          context.resourceId,
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(filters.q.trim().toLocaleLowerCase()))
    );
  });
}
export function groupNotificationEntries(
  items: Notification[],
  date: "created" | "occurred" = "occurred",
) {
  const groups = new Map<string, Notification[]>();
  for (const item of items) {
    const p = notificationPresentation(item);
    const context = notificationContext(item);
    const key = JSON.stringify([
      new Date(
        date === "created" ? item.createdAt : notificationInstant(item),
      ).toDateString(),
      context.audience,
      context.category,
      context.resourceType,
      context.resourceId,
      context.eventKey,
      p.serviceId,
      p.scheduleName,
      p.action,
      p.status,
      p.errorCode,
      p.action && !p.scheduleName ? item.id : null,
      item.content,
    ]);
    const previous = groups.get(key) ?? [];
    previous.push(item);
    groups.set(key, previous);
  }
  return [...groups.values()].map((entries) => {
    const latest = [...entries].sort(
      (a, b) =>
        Date.parse(notificationInstant(b)) - Date.parse(notificationInstant(a)),
    )[0];
    return {
      notification: { ...latest, read: entries.every((item) => item.read) },
      ids: entries.filter((item) => !item.read).map((item) => item.id),
      allIds: entries.map((item) => item.id),
      count: entries.reduce((sum, item) => sum + (item.occurrences ?? 1), 0),
    };
  });
}
