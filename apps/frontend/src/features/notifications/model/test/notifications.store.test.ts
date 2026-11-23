import { beforeEach, expect, it } from 'vitest';
import { parseNotification, useNotificationStore } from '../notifications.store';

const notification = { id: 1, content: 'Message', read: false, createdAt: '2026-11-17T09:00:00Z' };
beforeEach(() => useNotificationStore.getState().reset('7:0'));

it('rejects malformed socket payloads', () => {
  expect(parseNotification({ ...notification, id: -1 })).toBeNull();
  expect(parseNotification({ ...notification, createdAt: 'invalid' })).toBeNull();
  expect(parseNotification({ ...notification, content: {} })).toBeNull();
  expect(parseNotification({ ...notification, read: 'false' })).toBeNull();
  expect(parseNotification({ ...notification, id: '1' })?.id).toBe(1);
});

it('deduplicates snapshots and socket events without reverting a successful read', () => {
  const store = useNotificationStore.getState();
  store.merge([notification]); store.markRead([1]); store.merge([notification, notification]);
  expect(useNotificationStore.getState().notifications).toEqual([{ ...notification, read: true }]);
});

it('retains socket arrivals while merging an older snapshot and clears data on account reset', () => {
  const store = useNotificationStore.getState();
  store.merge([{ ...notification, id: 2, createdAt: '2026-11-17T10:00:00Z' }]);
  store.merge([notification]);
  expect(useNotificationStore.getState().notifications.map((item) => item.id)).toEqual([2, 1]);
  store.reset('8:0');
  expect(useNotificationStore.getState().notifications).toEqual([]);
});
