import { expect, it } from 'vitest';
import { emptyNotificationFilters, filterNotifications, groupNotificationEntries } from '../notificationEntries';
const notification = (id: number, status = 'FAILED', serviceId = 'service-1') => ({ id, read: id === 2, createdAt: '2026-11-19T09:00:00Z', content: 'tyravex:schedule:v1:' + JSON.stringify({ serviceId, serviceName: 'Bot Test', scheduleId: 'schedule-1', scheduleName: 'Backup #1', action: 'BACKUP', status }) });
it('groups repeated outcomes without merging services or hiding unread members', () => {
  const groups = groupNotificationEntries([notification(2), notification(1), notification(3, 'FAILED', 'service-2'), notification(4, 'COMPLETED')]);
  expect(groups).toHaveLength(3); expect(groups[0]).toMatchObject({ count: 2, ids: [1], notification: { read: false } });
});
it('filters outcome, service and search together', () => {
  expect(filterNotifications([notification(1), notification(2, 'COMPLETED')], { ...emptyNotificationFilters, status: 'error', serviceId: 'service-1', q: 'backup' }).map(item => item.id)).toEqual([1]);
});
