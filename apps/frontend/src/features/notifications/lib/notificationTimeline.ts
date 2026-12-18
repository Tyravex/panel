import type { Notification } from "../model/notifications.store";
import { notificationInstant } from "./notificationContext";
import { groupNotificationEntries } from "./notificationEntries";
import { notificationDay } from "./notificationPresentation";

/** Use local calendar days, not 24-hour buckets: DST can change a day's length. */
export function notificationTimelineGroups(
  notifications: Notification[],
  now: number,
  history = false,
) {
  const groups = new Map<
    string,
    {
      date: Date;
      day: ReturnType<typeof notificationDay>;
      entries: ReturnType<typeof groupNotificationEntries>;
    }
  >();
  const instant = (item: Notification) =>
    history ? item.createdAt : notificationInstant(item);
  for (const entry of groupNotificationEntries(
    notifications,
    history ? "created" : "occurred",
  ).sort(
    (a, b) =>
      Date.parse(instant(b.notification)) - Date.parse(instant(a.notification)),
  )) {
    const timestamp = instant(entry.notification);
    const date = new Date(timestamp);
    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const group = groups.get(key) ?? {
      date,
      day: notificationDay(timestamp, now),
      entries: [],
    };
    group.entries.push(entry);
    groups.set(key, group);
  }
  return [...groups].map(([key, group]) => ({ key, ...group }));
}
