import type { Notification } from '../model/notifications.store';
import { notificationPresentation } from './notificationPresentation';

export interface NotificationFiltersValue { status: string; serviceId: string; q: string }
export const emptyNotificationFilters: NotificationFiltersValue = { status: 'all', serviceId: '', q: '' };
export function filterNotifications(items: Notification[], filters: NotificationFiltersValue) {
  return items.filter(item => {
    const value = notificationPresentation(item);
    return (filters.status === 'all' || (filters.status === 'unread' ? !item.read : value.severity === filters.status)) &&
      (!filters.serviceId || value.serviceId === filters.serviceId) &&
      (!filters.q.trim() || [item.content, value.serviceName, value.scheduleName, value.serviceId].join(' ').toLocaleLowerCase().includes(filters.q.trim().toLocaleLowerCase()));
  });
}
export function groupNotificationEntries(items: Notification[]) {
  const groups = new Map<string, Notification[]>();
  for (const item of items) {
    const p = notificationPresentation(item);
    const key = JSON.stringify([new Date(item.createdAt).toDateString(), p.serviceId, p.scheduleName, p.action, p.status, p.errorCode, p.action && !p.scheduleName ? item.id : null, item.content]);
    const previous = groups.get(key) ?? []; previous.push(item); groups.set(key, previous);
  }
  return [...groups.values()].map(entries => {
    const latest = [...entries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    return { notification: { ...latest, read: entries.every(item => item.read) }, ids: entries.filter(item => !item.read).map(item => item.id), count: entries.length };
  });
}
