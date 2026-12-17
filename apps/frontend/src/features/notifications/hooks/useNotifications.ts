import { useCallback, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuthStore } from '@/app/store/auth.store';
import { api } from '@/shared/api/client';
import { parseNotification, useNotificationStore } from '../model/notifications.store';
import { getNotifications, markAsRead, markAllAsRead } from '../api/notifications.api';
import { getNotificationPreferences } from '../api/preferences.api';
import { useNotificationPreferencesStore } from '../model/notificationPreferences.store';
import { notificationPresentation } from '../lib/notificationPresentation';

const sessionKey = () => {
  const state = useAuthStore.getState();
  return state.user ? `${state.user.id}:${state.sessionVersion}` : null;
};

export const useNotifications = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const ownerKey = userId === undefined ? null : `${userId}:${version}`;
  const state = useNotificationStore();
  const preferences = useNotificationPreferencesStore();
  const request = useRef<{ controller: AbortController; sequence: number } | null>(null);
  const sequence = useRef(0);
  const current = useCallback(() => ownerKey !== null && sessionKey() === ownerKey && useNotificationStore.getState().ownerKey === ownerKey, [ownerKey]);
  const refresh = useCallback(async () => {
    if (!current()) return;
    request.current?.controller.abort();
    const controller = new AbortController(); const revision = ++sequence.current;
    request.current = { controller, sequence: revision };
    useNotificationStore.setState({ loading: true });
    const preferencesRevision = useNotificationPreferencesStore.getState().revision;
    try {
      const [notifications, settings] = await Promise.all([getNotifications(controller.signal), getNotificationPreferences(controller.signal).catch(() => null)]);
      if (!current() || controller.signal.aborted || request.current?.sequence !== revision) return;
      useNotificationStore.getState().merge(notifications);
      if (settings && useNotificationPreferencesStore.getState().revision === preferencesRevision)
        useNotificationPreferencesStore.setState({ ownerKey, showSuccess: settings.showSuccess });
      useNotificationStore.setState({ error: settings ? null : 'load' });
    } catch {
      if (current() && !controller.signal.aborted && request.current?.sequence === revision) useNotificationStore.setState({ error: 'load' });
    } finally {
      if (current() && request.current?.sequence === revision) useNotificationStore.setState({ loading: false });
    }
  }, [current, ownerKey]);

  useEffect(() => {
    useNotificationStore.getState().reset(ownerKey);
    if (!ownerKey) return;
    void refresh();
    const socket = io(new URL(api.defaults.baseURL ?? window.location.origin, window.location.origin).origin, { withCredentials: true, autoConnect: false });
    socket.on('connect', () => {
      if (!current()) return;
      useNotificationStore.setState({ connection: 'live' });
      void refresh();
    });
    const offline = () => { if (current()) useNotificationStore.setState({ connection: 'offline' }); };
    socket.on('disconnect', offline); socket.on('connect_error', offline);
    socket.on('notification', (raw: unknown) => {
      if (!current()) return;
      const notification = parseNotification(raw);
      if (notification) {
        useNotificationStore.getState().merge([notification]);
        window.dispatchEvent(new CustomEvent('tyravex:notification', { detail: notification }));
      }
    });
    const unsubscribe = useAuthStore.subscribe(() => {
      if (sessionKey() !== ownerKey) {
        request.current?.controller.abort();
        if (useNotificationStore.getState().ownerKey === ownerKey) useNotificationStore.getState().reset(null);
        socket.disconnect();
      }
    });
    socket.connect();
    const reconcile = () => { if (document.visibilityState === 'visible' && current()) void refresh(); };
    window.addEventListener('focus', reconcile);
    return () => {
      window.removeEventListener('focus', reconcile);
      unsubscribe(); request.current?.controller.abort(); socket.removeAllListeners(); socket.disconnect();
      if (useNotificationStore.getState().ownerKey === ownerKey) useNotificationStore.getState().reset(null);
    };
  }, [ownerKey, current, refresh]);

  const markAsReadHandler = async (id: number) => {
    const snapshot = useNotificationStore.getState();
    if (!current() || snapshot.markingAll || snapshot.pendingIds.includes(id) || !snapshot.notifications.some((item) => item.id === id && !item.read)) return;
    useNotificationStore.setState({ pendingIds: [...snapshot.pendingIds, id], error: null });
    try { await markAsRead(id); if (current()) useNotificationStore.getState().markRead([id]); }
    catch { if (current()) useNotificationStore.setState({ error: 'read' }); }
    finally { if (current()) useNotificationStore.setState((latest) => ({ pendingIds: latest.pendingIds.filter((value) => value !== id) })); }
  };
  const markAllAsReadHandler = async () => {
    const snapshot = useNotificationStore.getState();
    if (!current() || snapshot.markingAll || snapshot.pendingIds.length) return;
    const ids = snapshot.notifications.filter((item) => !item.read).map((item) => item.id);
    if (!ids.length) return;
    useNotificationStore.setState({ markingAll: true, error: null });
    try {
      await markAllAsRead();
      if (current()) { useNotificationStore.getState().markRead(ids); await refresh(); }
    } catch { if (current()) useNotificationStore.setState({ error: 'read' }); }
    finally { if (current()) useNotificationStore.setState({ markingAll: false }); }
  };
  const owned = state.ownerKey === ownerKey;
  const visible = owned ? state.notifications.filter(item => (preferences.ownerKey === ownerKey && preferences.showSuccess) || notificationPresentation(item).severity !== 'success') : [];
  return { notifications: visible, loading: !owned || state.loading,
    error: owned ? state.error : null, connection: owned ? state.connection : 'connecting' as const,
    pendingIds: owned ? state.pendingIds : [], markingAll: owned && state.markingAll,
    markAsReadHandler, markAllAsReadHandler, refresh };
};
