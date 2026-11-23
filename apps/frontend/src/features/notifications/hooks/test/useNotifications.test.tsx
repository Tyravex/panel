// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/app/store/auth.store';
import type { User } from '@/entities/User';
import { useNotificationStore } from '../../model/notifications.store';
import { useNotifications } from '../useNotifications';
import { useNotificationPreferencesStore } from '../../model/notificationPreferences.store';
import { getNotificationPreferences } from '../../api/preferences.api';

const mocks = vi.hoisted(() => ({ get: vi.fn(), read: vi.fn(), all: vi.fn(), io: vi.fn() }));
vi.mock('../../api/notifications.api', () => ({ getNotifications: mocks.get, markAsRead: mocks.read, markAllAsRead: mocks.all }));
vi.mock('@/shared/api/client', () => ({ api: { defaults: { baseURL: 'http://localhost:3000' } } }));
vi.mock('socket.io-client', () => ({ io: mocks.io }));
vi.mock('../../api/preferences.api', () => ({ getNotificationPreferences: vi.fn().mockResolvedValue({ showSuccess: true }) }));
let sockets: { handlers: Map<string, (...args: unknown[]) => void>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; removeAllListeners: ReturnType<typeof vi.fn> }[];
const message = { id: 1, content: 'Private A', createdAt: '2026-11-17T09:00:00.000Z', read: false };
const other = { ...message, id: 2, content: 'Private B' };

beforeEach(() => {
  vi.clearAllMocks(); sockets = [];
  useAuthStore.setState({ user: { id: 7 } as User, sessionVersion: 0 });
  useNotificationStore.getState().reset(null);
  useNotificationPreferencesStore.setState({ ownerKey: null, showSuccess: true, revision: 0 });
  mocks.get.mockResolvedValue([message]); mocks.read.mockResolvedValue(undefined); mocks.all.mockResolvedValue(undefined);
  mocks.io.mockImplementation(() => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const socket = { handlers, connect: vi.fn(), disconnect: vi.fn(), removeAllListeners: vi.fn(), on: (name: string, handler: (...args: unknown[]) => void) => { handlers.set(name, handler); } };
    sockets.push(socket); return socket;
  });
});
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }); useNotificationStore.getState().reset(null); });

it('merges socket arrivals during loading and refreshes after reconnect', async () => {
  let resolve!: (value: typeof message[]) => void;
  mocks.get.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
  const hook = renderHook(useNotifications);
  act(() => sockets[0].handlers.get('notification')?.(other));
  await act(async () => { resolve([message]); });
  expect(hook.result.current.notifications).toHaveLength(2);
  mocks.get.mockResolvedValue([{ ...message, read: true }, other]);
  act(() => sockets[0].handlers.get('connect')?.());
  await waitFor(() => expect(hook.result.current.notifications.find((item) => item.id === 1)?.read).toBe(true));
  expect(hook.result.current.connection).toBe('live');
});

it('discards late requests and socket events after switching accounts or logging out', async () => {
  let resolve!: (value: typeof message[]) => void;
  mocks.get.mockReturnValueOnce(new Promise((done) => { resolve = done; })).mockResolvedValueOnce([other]);
  const hook = renderHook(useNotifications);
  act(() => useAuthStore.setState({ user: { id: 8 } as User }));
  await waitFor(() => expect(hook.result.current.notifications[0]?.content).toBe('Private B'));
  await act(async () => { resolve([message]); sockets[0].handlers.get('notification')?.(message); });
  expect(hook.result.current.notifications.map((item) => item.content)).toEqual(['Private B']);
  act(() => useAuthStore.getState().logout());
  expect(useNotificationStore.getState().notifications).toEqual([]);
  expect(hook.result.current.notifications).toEqual([]);
  expect(sockets[0].disconnect).toHaveBeenCalled();
});

it('keeps unread status when the read request fails and reports an actionable error', async () => {
  mocks.read.mockRejectedValue(new Error('Offline'));
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.notifications).toHaveLength(1));
  await act(async () => { await hook.result.current.markAsReadHandler(1); });
  expect(hook.result.current.notifications[0].read).toBe(false);
  expect(hook.result.current.error).toBe('read');
  expect(hook.result.current.pendingIds).toEqual([]);
});

it('marks a captured batch only after acknowledgement and retains later unread arrivals', async () => {
  let acknowledge!: () => void;
  mocks.all.mockReturnValue(new Promise<void>((resolve) => { acknowledge = resolve; }));
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.notifications).toHaveLength(1));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.markAllAsReadHandler(); });
  expect(hook.result.current.notifications[0].read).toBe(false);
  act(() => sockets[0].handlers.get('notification')?.(other));
  mocks.get.mockResolvedValue([{ ...message, read: true }, other]);
  await act(async () => { acknowledge(); await pending; });
  expect(hook.result.current.notifications.find((item) => item.id === 1)?.read).toBe(true);
  expect(hook.result.current.notifications.find((item) => item.id === 2)?.read).toBe(false);
});

it('reports initial loading failures and allows an explicit retry', async () => {
  mocks.get.mockRejectedValueOnce(new Error('Offline'));
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.error).toBe('load'));
  await act(async () => { await hook.result.current.refresh(); });
  expect(hook.result.current.error).toBeNull();
  expect(hook.result.current.notifications).toHaveLength(1);
});

it('hides successes when disabled while retaining errors and full stored history', async () => {
  const success = { ...message, id: 10, content: 'Service schedule BACKUP: COMPLETED (service-1).' };
  const failure = { ...message, id: 11, content: 'Service schedule BACKUP: FAILED (service-1).' };
  mocks.get.mockResolvedValue([success, failure]);
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.notifications).toHaveLength(2));
  act(() => useNotificationPreferencesStore.setState(state => ({ ownerKey: '7:0', showSuccess: false, revision: state.revision + 1 })));
  expect(hook.result.current.notifications.map(item => item.id)).toEqual([11]);
  expect(useNotificationStore.getState().notifications).toHaveLength(2);
});

it('keeps error notifications available when preference loading fails', async () => {
  vi.mocked(getNotificationPreferences).mockRejectedValueOnce(new Error('Preferences unavailable'));
  mocks.get.mockResolvedValue([{ ...message, content: 'Service schedule BACKUP: FAILED (service-1).' }]);
  const hook = renderHook(useNotifications);
  await waitFor(() => expect(hook.result.current.notifications).toHaveLength(1));
  expect(hook.result.current.error).toBe('load');
});

it('bridges owned live notifications to feature refresh and ignores a logged-out socket', async () => {
  const received = vi.fn();
  window.addEventListener('tyravex:notification', received);
  try {
    const hook = renderHook(useNotifications);
    await waitFor(() => expect(hook.result.current.notifications).toHaveLength(1));
    act(() => sockets[0].handlers.get('notification')?.(other));
    expect(received).toHaveBeenCalledTimes(1);
    expect(received.mock.calls[0][0].detail).toEqual(other);
    act(() => useAuthStore.getState().logout());
    act(() => sockets[0].handlers.get('notification')?.(message));
    expect(received).toHaveBeenCalledTimes(1);
  } finally { window.removeEventListener('tyravex:notification', received); }
});
