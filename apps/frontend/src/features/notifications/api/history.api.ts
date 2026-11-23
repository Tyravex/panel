import type { NotificationHistoryResponse } from "@shared/types";
import { api } from "@/shared/api/client";
import { parseNotification } from "../model/notifications.store";
import type { NotificationFiltersValue } from "../lib/notificationEntries";
export async function getNotificationHistory(
  filters: NotificationFiltersValue,
  cursor: number | undefined,
  signal?: AbortSignal,
): Promise<NotificationHistoryResponse> {
  const { data } = await api.get<NotificationHistoryResponse>(
    "/notifications/history",
    {
      signal,
      params: {
        status: filters.status,
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
        cursor,
        limit: 25,
      },
    },
  );
  if (
    !Array.isArray(data?.items) ||
    (data.nextCursor !== null &&
      (!Number.isSafeInteger(data.nextCursor) || data.nextCursor <= 0))
  )
    throw new Error("Invalid notification history");
  return {
    items: data.items
      .map(parseNotification)
      .filter((item): item is NonNullable<typeof item> => item !== null),
    nextCursor: data.nextCursor,
  };
}
