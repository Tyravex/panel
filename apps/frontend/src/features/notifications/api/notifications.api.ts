import { api } from '@/shared/api/client';
import { parseNotification } from '../model/notifications.store';

export async function getNotifications(signal?: AbortSignal) {
  const response = await api.get<unknown>('/notifications', { signal });
  if (!Array.isArray(response.data)) throw new Error('Invalid notifications response');
  return response.data.map(parseNotification).filter((item) => item !== null);
}
export async function markAsRead(id: number) {
  const response = await api.patch<boolean>(`/notifications/${id}/read`);
  if (response.data !== true) throw new Error('Notification was not updated');
}
export async function markAllAsRead() {
  const response = await api.patch<{ count: number }>('/notifications/read-all');
  if (!Number.isSafeInteger(response.data?.count) || response.data.count < 0) throw new Error('Invalid notification update response');
}
