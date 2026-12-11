import { create } from 'zustand';

export type { NotificationRecord as Notification } from "@shared/types";
import type { NotificationRecord as Notification } from "@shared/types";
export type NotificationConnection = 'connecting' | 'live' | 'offline';

export function parseNotification(raw: unknown): Notification | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const id = typeof value.id === 'string' && /^[0-9]+$/.test(value.id) ? Number(value.id) : value.id;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || typeof value.content !== 'string' ||
      typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
      (value.read !== undefined && typeof value.read !== 'boolean')) return null;
  return { id, content: value.content.length > 16000 ? value.content.slice(0, 16000) + '\u2026' : value.content, read: value.read === true, createdAt: new Date(value.createdAt).toISOString() };
}

interface Store {
  ownerKey: string | null;
  notifications: Notification[];
  loading: boolean;
  error: 'load' | 'read' | null;
  connection: NotificationConnection;
  pendingIds: number[];
  markingAll: boolean;
  reset: (ownerKey: string | null) => void;
  merge: (notifications: Notification[]) => void;
  markRead: (ids: number[]) => void;
}

const initial = { notifications: [] as Notification[], loading: false, error: null, connection: 'connecting' as const, pendingIds: [] as number[], markingAll: false };

export const useNotificationStore = create<Store>((set) => ({
  ...initial, ownerKey: null,
  reset: (ownerKey) => set({ ...initial, ownerKey }),
  merge: (incoming) => set((state) => {
    const entries = new Map(state.notifications.map((item) => [item.id, item]));
    for (const item of incoming) {
      const previous = entries.get(item.id);
      // Reading is monotonic, including delayed snapshots and duplicate socket events.
      entries.set(item.id, { ...item, read: item.read || previous?.read === true });
    }
    return { notifications: [...entries.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id) };
  }),
  markRead: (ids) => set((state) => {
    const selected = new Set(ids);
    return { notifications: state.notifications.map((item) => selected.has(item.id) ? { ...item, read: true } : item) };
  }),
}));
