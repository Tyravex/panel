import {
  normalizeNotificationPreferences,
  notificationEventEnabled,
  type NotificationAudience,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useNotificationStore } from "../model/notifications.store";
import { useNotificationPreferencesStore } from "../model/notificationPreferences.store";
import { notificationPresentation } from "../lib/notificationPresentation";
import { markAsRead, markNotificationBatch } from "../api/notifications.api";
import {
  canDisplayNotification,
  notificationContext,
} from "../lib/notificationContext";
import { useNotificationRuntime } from "./useNotificationRuntime";
import { notificationPermissionKey } from "../lib/notificationIdentity";

export const useNotifications = (
  audience: NotificationAudience = "PERSONAL",
) => {
  const permissions = useAuthStore((state) => state.user?.permissions);
  const state = useNotificationStore();
  const preferences = useNotificationPreferencesStore();
  const { ownerKey, current, refresh, announceChange } =
    useNotificationRuntime(audience);
  const mutationContext = () => {
    const version = useNotificationStore.getState().contextVersion;
    const permissionKey = notificationPermissionKey(
      useAuthStore.getState().user?.permissions,
    );
    // A delayed mutation must not change a newer view, even after returning to the same audience.
    return () =>
      current() &&
      useNotificationStore.getState().contextVersion === version &&
      useNotificationStore.getState().audience === audience &&
      notificationPermissionKey(useAuthStore.getState().user?.permissions) ===
        permissionKey;
  };
  const markAsReadHandler = async (id: number) => {
    const snapshot = useNotificationStore.getState();
    const active = mutationContext();
    if (
      !active() ||
      snapshot.markingAll ||
      snapshot.pendingIds.includes(id) ||
      !snapshot.notifications.some((item) => item.id === id && !item.read)
    )
      return;
    useNotificationStore.setState({
      pendingIds: [...snapshot.pendingIds, id],
      error: null,
    });
    const item = snapshot.notifications.find((item) => item.id === id)!;
    const occurrence = item.occurrences ?? 1;
    try {
      const confirmed =
        item.occurrences === undefined
          ? (await markAsRead(id), [id])
          : await markNotificationBatch([{ id, occurrences: occurrence }]);
      if (
        active() &&
        confirmed.includes(id) &&
        (useNotificationStore
          .getState()
          .notifications.find((item) => item.id === id)?.occurrences ?? 1) <=
          occurrence
      )
        useNotificationStore.getState().markRead([id]);
      if (active()) {
        announceChange();
        await refresh();
      }
    } catch {
      if (active()) useNotificationStore.setState({ error: "read" });
    } finally {
      if (active())
        useNotificationStore.setState((latest) => ({
          pendingIds: latest.pendingIds.filter((value) => value !== id),
        }));
    }
  };
  const markAllAsReadHandler = async (visibleIds?: number[]) => {
    const snapshot = useNotificationStore.getState();
    const active = mutationContext();
    if (!active() || snapshot.markingAll || snapshot.pendingIds.length) return;
    const selected = snapshot.notifications.filter(
      (item) =>
        !item.read &&
        (!visibleIds || visibleIds.includes(item.id)) &&
        canDisplayNotification(item, useAuthStore.getState().user?.permissions),
    );
    const ids = selected.map((item) => item.id);
    if (!ids.length) return;
    useNotificationStore.setState({ markingAll: true, error: null });
    try {
      const confirmed = await markNotificationBatch(
        selected.map((item) => ({
          id: item.id,
          occurrences: item.occurrences ?? 1,
        })),
      );
      if (active()) {
        const latest = useNotificationStore.getState();
        latest.markRead(
          confirmed.filter(
            (id) =>
              (latest.notifications.find((item) => item.id === id)
                ?.occurrences ?? 1) <=
              (selected.find((item) => item.id === id)?.occurrences ?? 1),
          ),
        );
        announceChange();
        await refresh();
      }
    } catch {
      if (active()) useNotificationStore.setState({ error: "read" });
    } finally {
      if (active()) useNotificationStore.setState({ markingAll: false });
    }
  };

  const markAsUnreadHandler = async (ids: number[]) => {
    const snapshot = useNotificationStore.getState();
    const active = mutationContext();
    if (!active() || snapshot.markingAll || snapshot.pendingIds.length) return;
    const selected = snapshot.notifications.filter(
      (item) =>
        ids.includes(item.id) &&
        item.read &&
        canDisplayNotification(item, permissions),
    );
    if (!selected.length) return;
    useNotificationStore.setState({
      pendingIds: selected.map((item) => item.id),
      error: null,
    });
    try {
      await markNotificationBatch(
        selected.map((item) => ({
          id: item.id,
          occurrences: item.occurrences ?? 1,
        })),
        undefined,
        false,
      );
      if (active()) {
        announceChange();
        await refresh();
      }
    } catch {
      if (active()) useNotificationStore.setState({ error: "read" });
    } finally {
      if (active()) useNotificationStore.setState({ pendingIds: [] });
    }
  };
  const owned = state.ownerKey === ownerKey;
  const settings = normalizeNotificationPreferences(
    preferences.ownerKey === ownerKey
      ? { ...preferences.preferences, showSuccess: preferences.showSuccess }
      : undefined,
  );
  const summary =
    owned && state.summaryPermissions === notificationPermissionKey(permissions)
      ? state.summary
      : null;
  return {
    notifications: owned
      ? state.notifications.filter(
          (item) =>
            notificationContext(item).audience === audience &&
            canDisplayNotification(item, permissions) &&
            (audience === "ADMIN" ||
              (item.delivery
                ? item.delivery.panel
                : settings.channels.panel &&
                  notificationEventEnabled(settings, {
                    ...notificationContext(item),
                    severity: notificationPresentation(item).severity,
                  }))),
        )
      : [],
    loading: !owned || state.loading,
    error: owned ? state.error : null,
    connection: owned ? state.connection : ("connecting" as const),
    pendingIds: owned ? state.pendingIds : [],
    markingAll: owned && state.markingAll,
    summary,
    summaryStale: !owned || state.summaryStale,
    unread: summary
      ? audience === "ADMIN"
        ? (summary.administrative?.unread ?? 0)
        : summary.personal.unread
      : null,
    markAsReadHandler,
    markAsUnreadHandler,
    markAllAsReadHandler,
    refresh,
  };
};
