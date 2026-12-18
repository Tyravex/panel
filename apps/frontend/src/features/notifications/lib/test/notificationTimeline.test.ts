import { expect, it } from "vitest";
import type { Notification } from "../../model/notifications.store";
import { notificationTimelineGroups } from "../notificationTimeline";

const entry = (id: number, date: Date): Notification => ({
  id,
  createdAt: date.toISOString(),
  content: `Event ${id}`,
  read: false,
});

it("orders unsorted events by calendar day and keeps older dates separate", () => {
  const now = new Date(2026, 11, 18, 12);
  const rows = [
    entry(1, new Date(2026, 11, 14)),
    entry(2, now),
    entry(3, new Date(2026, 11, 16)),
    entry(4, new Date(2026, 11, 17)),
  ];
  const groups = notificationTimelineGroups(rows, now.getTime());
  expect(groups.map((group) => group.day)).toEqual([
    "today",
    "yesterday",
    "earlier",
    "earlier",
  ]);
  expect(groups.map((group) => group.entries[0].notification.id)).toEqual([
    2, 4, 3, 1,
  ]);
});

it("places live repetitions at their last occurrence while history retains creation dates", () => {
  const now = new Date(2026, 11, 18, 12);
  const original = entry(1, new Date(2026, 11, 16));
  original.lastOccurredAt = now.toISOString();
  expect(notificationTimelineGroups([original], now.getTime())[0].day).toBe(
    "today",
  );
  expect(
    notificationTimelineGroups([original], now.getTime(), true)[0].day,
  ).toBe("earlier");
});

it("keeps creation days separate in history even if both incidents repeated today", () => {
  const now = new Date(2026, 11, 18, 12);
  const older = {
    ...entry(1, new Date(2026, 11, 16)),
    content: "Repeated incident",
    lastOccurredAt: now.toISOString(),
  };
  const newer = { ...entry(2, now), content: older.content };
  expect(
    notificationTimelineGroups([older, newer], now.getTime()),
  ).toHaveLength(1);
  expect(
    notificationTimelineGroups([older, newer], now.getTime(), true).map(
      (group) => group.day,
    ),
  ).toEqual(["today", "earlier"]);
});
