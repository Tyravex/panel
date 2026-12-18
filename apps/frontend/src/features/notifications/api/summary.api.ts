import type { NotificationSummary } from "@shared/types";
import { api } from "@/shared/api/client";

export function parseNotificationSummary(value: unknown): NotificationSummary {
  if (!value || typeof value !== "object")
    throw new Error("Invalid notification summary");
  const row = value as NotificationSummary;
  const count = (value: unknown) =>
    Number.isSafeInteger(value) && (value as number) >= 0;
  if (
    !count(row.personal?.unread) ||
    (row.administrative !== null &&
      (!row.administrative ||
        !["unread", "criticalUnread", "errorUnread", "importantUnread"].every(
          (key) =>
            count(
              (row.administrative as unknown as Record<string, unknown>)[key],
            ),
        ) ||
        row.administrative.importantUnread !==
          row.administrative.errorUnread + row.administrative.criticalUnread ||
        row.administrative.importantUnread > row.administrative.unread))
  )
    throw new Error("Invalid notification summary");
  return {
    personal: { unread: row.personal.unread },
    administrative: row.administrative ? { ...row.administrative } : null,
  };
}
export async function getNotificationSummary(signal?: AbortSignal) {
  return parseNotificationSummary(
    (await api.get<unknown>("/notifications/summary", { signal })).data,
  );
}
