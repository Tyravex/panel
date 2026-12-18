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
        ...(filters.unreadOnly ? { unread: "true" } : {}),
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.serviceId ? { serviceId: filters.serviceId } : {}),
        ...(filters.audience ? { audience: filters.audience } : {}),
        ...(filters.category ? { category: filters.category } : {}),
        ...(filters.resourceType ? { resourceType: filters.resourceType } : {}),
        ...(filters.from
          ? { from: new Date(`${filters.from}T00:00:00`).toISOString() }
          : {}),
        ...(filters.to
          ? { to: new Date(`${filters.to}T23:59:59.999`).toISOString() }
          : {}),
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
