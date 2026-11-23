import { api } from '@/shared/api/client';
import type { NotificationPreferences } from '@shared/types';
export type { NotificationPreferences } from '@shared/types';
export async function getNotificationPreferences(signal?: AbortSignal): Promise<NotificationPreferences> {
  const { data } = await api.get('/notifications/preferences', { signal });
  if (typeof data?.showSuccess !== 'boolean') throw new Error('Invalid notification preferences');
  return { showSuccess: data.showSuccess };
}
export async function saveNotificationPreferences(showSuccess: boolean): Promise<NotificationPreferences> {
  const { data } = await api.patch('/notifications/preferences', { showSuccess });
  if (typeof data?.showSuccess !== 'boolean') throw new Error('Invalid notification preferences');
  return { showSuccess: data.showSuccess };
}
