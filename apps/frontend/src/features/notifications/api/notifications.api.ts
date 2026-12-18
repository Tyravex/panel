import { api } from "@/shared/api/client";
import { parseNotification } from "../model/notifications.store";

export async function getNotifications(
  signal?: AbortSignal,
  audience: "PERSONAL" | "ADMIN" = "PERSONAL",
) {
  const response = await api.get<unknown>("/notifications", {
    signal,
    params: { audience: audience === "ADMIN" ? "admin" : "personal" },
  });
  if (!Array.isArray(response.data))
    throw new Error("Invalid notifications response");
  return response.data.map(parseNotification).filter((item) => item !== null);
}
export async function markAsRead(id: number) {
  const response = await api.patch<boolean>(`/notifications/${id}/read`);
  if (response.data !== true) throw new Error("Notification was not updated");
}
export async function markAllAsRead() {
  const response = await api.patch<{ count: number }>(
    "/notifications/read-all",
  );
  if (!Number.isSafeInteger(response.data?.count) || response.data.count < 0)
    throw new Error("Invalid notification update response");
}
export async function markNotificationBatch(
  items: { id: number; occurrences: number }[],
  signal?: AbortSignal,
  read = true,
): Promise<number[]> {
  const { data } = await api.patch<{ count: number; ids: number[] }>(
    read ? "/notifications/read-batch" : "/notifications/unread-batch",
    { items },
    { signal },
  );
  if (
    !Number.isSafeInteger(data?.count) ||
    data.count < 0 ||
    !Array.isArray(data.ids) ||
    data.ids.some(
      (id) =>
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        !items.some((item) => item.id === id),
    )
  )
    throw new Error("Invalid notification batch response");
  return data.ids;
}
