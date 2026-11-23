import { beforeEach, expect, it, vi } from 'vitest';
import { getNotifications, markAsRead } from '../notifications.api';

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('@/shared/api/client', () => ({ api: { get: mocks.get, patch: mocks.patch } }));
beforeEach(() => vi.clearAllMocks());
it('does not treat a false read acknowledgement as success', async () => {
  mocks.patch.mockResolvedValue({ data: false });
  await expect(markAsRead(1)).rejects.toThrow('not updated');
});
it('validates list responses and ignores malformed entries', async () => {
  mocks.get.mockResolvedValueOnce({ data: '' });
  await expect(getNotifications()).rejects.toThrow('Invalid notifications response');
  mocks.get.mockResolvedValue({ data: [null, { id: 1, content: 'Valid', read: false, createdAt: '2026-11-17T09:00:00Z' }] });
  expect(await getNotifications()).toHaveLength(1);
});
