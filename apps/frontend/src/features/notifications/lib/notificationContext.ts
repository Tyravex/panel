import {
  canReadNotificationMetadata,
  normalizeNotificationMetadata,
} from "@shared/types";
import type { Notification } from "../model/notifications.store";

export const notificationContext = normalizeNotificationMetadata;

/** Server authorization is authoritative; this also hides cached administrative rows after role changes. */
export function canDisplayNotification(
  item: Notification,
  permissions: readonly string[] | undefined,
) {
  return canReadNotificationMetadata(notificationContext(item), permissions);
}

export function notificationInstant(item: Notification): string {
  return item.lastOccurredAt ?? item.createdAt;
}
