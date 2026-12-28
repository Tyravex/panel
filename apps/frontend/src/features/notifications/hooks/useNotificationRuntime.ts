import { useCallback, useEffect, useRef } from "react";
import { io } from "socket.io-client";
import {
  normalizeNotificationPreferences,
  type NotificationAudience,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import { api } from "@/shared/api/client";
import { getNotifications } from "../api/notifications.api";
import { getNotificationSummary } from "../api/summary.api";
import { getNotificationPreferences } from "../api/preferences.api";
import {
  parseNotification,
  useNotificationStore,
} from "../model/notifications.store";
import { useNotificationPreferencesStore } from "../model/notificationPreferences.store";
import {
  canDisplayNotification,
  notificationContext,
} from "../lib/notificationContext";
import { notificationPermissionKey } from "../lib/notificationIdentity";

export const notificationOwnerKey = () => {
  const state = useAuthStore.getState();
  return state.user ? `${state.user.id}:${state.sessionVersion}` : null;
};

/** One runtime owns the socket, refresh coordinator and cross-tab hints. Sidebar consumers only select state. */
export function useNotificationRuntime(audience: NotificationAudience) {
  const userId = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const ownerKey = userId === undefined ? null : `${userId}:${version}`;
  const request = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const scopeSocket = useRef<(() => void) | null>(null);
  const refreshSoon = useRef<(() => void) | null>(null);
  const crossTab = useRef<BroadcastChannel | null>(null);
  const current = useCallback(
    () =>
      ownerKey !== null &&
      notificationOwnerKey() === ownerKey &&
      useNotificationStore.getState().ownerKey === ownerKey,
    [ownerKey],
  );
  const refresh = useCallback(async () => {
    if (!current()) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const revision = ++sequence.current;
    const initial = useNotificationStore.getState(),
      scope = initial.audience;
    const permissions = notificationPermissionKey(
      useAuthStore.getState().user?.permissions,
    );
    const baseline = initial.notifications;
    const preferenceRevision =
      useNotificationPreferencesStore.getState().revision;
    useNotificationStore.setState({ loading: true });
    const active = () =>
      current() &&
      !controller.signal.aborted &&
      sequence.current === revision &&
      useNotificationStore.getState().audience === scope &&
      notificationPermissionKey(useAuthStore.getState().user?.permissions) ===
        permissions;
    try {
      const [list, counts, preferences] = await Promise.allSettled([
        getNotifications(controller.signal, scope),
        getNotificationSummary(controller.signal),
        scope === "ADMIN"
          ? getNotificationPreferences(controller.signal, true)
          : getNotificationPreferences(controller.signal),
      ]);
      if (!active()) return;
      if (list.status === "fulfilled")
        useNotificationStore.getState().reconcile(
          list.value.filter(
            (row) =>
              notificationContext(row).audience === scope &&
              canDisplayNotification(
                row,
                useAuthStore.getState().user?.permissions,
              ),
          ),
          baseline,
        );
      if (counts.status === "fulfilled") {
        useNotificationStore.setState({
          summary: counts.value,
          summaryStale: false,
          summaryPermissions: permissions,
        });
        if (!counts.value.administrative)
          useNotificationStore.setState((state) => ({
            notifications: state.notifications.filter(
              (row) => notificationContext(row).audience !== "ADMIN",
            ),
          }));
      } else useNotificationStore.setState({ summaryStale: true });
      if (
        preferences.status === "fulfilled" &&
        useNotificationPreferencesStore.getState().revision ===
          preferenceRevision
      )
        useNotificationPreferencesStore.setState({
          ...(useNotificationPreferencesStore.getState().ownerKey !== ownerKey
            ? {
                preferences: null,
                administrativePreferences: null,
                showSuccess: true,
              }
            : {}),
          ownerKey,
          ...(scope === "ADMIN"
            ? {
                administrativePreferences: normalizeNotificationPreferences(
                  preferences.value,
                ),
              }
            : {
                showSuccess: preferences.value.showSuccess,
                preferences: normalizeNotificationPreferences(
                  preferences.value,
                ),
              }),
        });
      useNotificationStore.setState({
        error:
          list.status === "rejected" ||
          counts.status === "rejected" ||
          preferences.status === "rejected"
            ? "load"
            : null,
      });
    } finally {
      if (active()) useNotificationStore.setState({ loading: false });
    }
  }, [current, ownerKey]);

  useEffect(() => {
    useNotificationStore.getState().reset(ownerKey);
    if (!ownerKey || userId === undefined) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let authRequest: AbortController | null = null;
    let permissionKey = notificationPermissionKey(
      useAuthStore.getState().user?.permissions,
    );
    const schedule = () => {
      if (!current()) return;
      useNotificationStore.setState({ summaryStale: true });
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        window.dispatchEvent(new Event("tyravex:notification-invalidated"));
        void refresh();
      }, 150);
    };
    refreshSoon.current = schedule;
    const socket = io(
      new URL(
        api.defaults.baseURL ?? window.location.origin,
        window.location.origin,
      ).origin,
      {
        withCredentials: true,
        autoConnect: false,
        auth: { notificationAudience: "PERSONAL" },
      },
    );
    const setScope = () => {
      if (!current()) return;
      const scope = useNotificationStore.getState().audience;
      socket.auth = { notificationAudience: scope };
      socket.emit?.("notifications:context", { audience: scope });
    };
    scopeSocket.current = setScope;
    socket.on("connect", () => {
      if (current()) {
        useNotificationStore.setState({ connection: "live" });
        setScope();
        schedule();
      }
    });
    socket.on("notifications:ready", () => {
      setScope();
      schedule();
    });
    const offline = (reason?: unknown) => {
      if (current()) {
        // A server-side session rejection differs from a transient network outage.
        if (reason === "io server disconnect") {
          request.current?.abort();
          useNotificationStore.setState({
            summary: null,
            notifications: [],
            pendingIds: [],
          });
          window.dispatchEvent(new Event("tyravex:notification-authorization"));
        }
        useNotificationStore.setState({
          connection: "offline",
          summaryStale: true,
        });
      }
    };
    socket.on("disconnect", offline);
    socket.on("connect_error", offline);
    socket.on("notifications:changed", schedule);
    socket.on("notifications:authorization", async () => {
      if (!current() || authRequest) return;
      window.dispatchEvent(new Event("tyravex:notification-authorization"));
      request.current?.abort();
      useNotificationStore.setState({
        summary: null,
        summaryStale: true,
        notifications: [],
      });
      const controller = new AbortController();
      authRequest = controller;
      try {
        const { data } = await api.get<User>("/auth/me", {
          signal: controller.signal,
        });
        if (current() && !controller.signal.aborted && data.id === userId) {
          useAuthStore.getState().setUser(data);
          schedule();
        }
      } catch {
        offline();
      } finally {
        if (authRequest === controller) authRequest = null;
      }
    });
    socket.on("notification", (raw: unknown) => {
      if (!current()) return;
      schedule();
      const row = parseNotification(raw),
        state = useNotificationStore.getState();
      if (
        !row ||
        notificationContext(row).audience !== state.audience ||
        !canDisplayNotification(row, useAuthStore.getState().user?.permissions)
      )
        return;
      const previous = state.notifications.find((item) => item.id === row.id);
      state.merge([row]);
      const latest = useNotificationStore
        .getState()
        .notifications.find((item) => item.id === row.id);
      if (
        latest &&
        (!previous ||
          (latest.occurrences ?? 1) > (previous.occurrences ?? 1) ||
          (latest.deliveryRevision ?? 1) > (previous.deliveryRevision ?? 1) ||
          (latest.resolvedAt ?? null) !== (previous.resolvedAt ?? null))
      )
        window.dispatchEvent(
          new CustomEvent("tyravex:notification", { detail: latest }),
        );
    });
    if (typeof BroadcastChannel !== "undefined") {
      crossTab.current = new BroadcastChannel(
        `tyravex:notifications:${userId}`,
      );
      crossTab.current.onmessage = (event: MessageEvent<unknown>) => {
        if (event.data === "changed") schedule();
      };
    }
    const unsubscribe = useAuthStore.subscribe(() => {
      if (!current()) {
        request.current?.abort();
        authRequest?.abort();
        if (useNotificationStore.getState().ownerKey === ownerKey)
          useNotificationStore.getState().reset(null);
        socket.disconnect();
        return;
      }
      const next = notificationPermissionKey(
        useAuthStore.getState().user?.permissions,
      );
      if (permissionKey !== next) {
        permissionKey = next;
        request.current?.abort();
        useNotificationStore.setState((state) => ({
          contextVersion: state.contextVersion + 1,
          pendingIds: [],
          markingAll: false,
          error: null,
          summary: null,
          summaryStale: true,
          notifications: state.notifications.filter((row) =>
            canDisplayNotification(
              row,
              useAuthStore.getState().user?.permissions,
            ),
          ),
        }));
        setScope();
        schedule();
      }
    });
    socket.connect();
    const visible = () => {
      if (document.visibilityState === "visible") schedule();
    };
    window.addEventListener("focus", visible);
    const refreshFromView = () => {
      schedule();
      crossTab.current?.postMessage("changed");
    };
    window.addEventListener("tyravex:notification-refresh", refreshFromView);
    document.addEventListener("visibilitychange", visible);
    // A single visible-tab fallback also reconciles retention or changes made outside this process.
    const poll = setInterval(visible, 30000);
    return () => {
      clearInterval(poll);
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener("focus", visible);
      window.removeEventListener(
        "tyravex:notification-refresh",
        refreshFromView,
      );
      document.removeEventListener("visibilitychange", visible);
      unsubscribe();
      request.current?.abort();
      authRequest?.abort();
      crossTab.current?.close();
      crossTab.current = null;
      scopeSocket.current = null;
      refreshSoon.current = null;
      socket.removeAllListeners();
      socket.disconnect();
      if (useNotificationStore.getState().ownerKey === ownerKey)
        useNotificationStore.getState().reset(null);
    };
  }, [ownerKey, userId, current, refresh]);

  useEffect(() => {
    if (!current()) return;
    if (useNotificationStore.getState().audience !== audience) {
      request.current?.abort();
      useNotificationStore.setState((state) => ({
        audience,
        contextVersion: state.contextVersion + 1,
        notifications: [],
        pendingIds: [],
        markingAll: false,
        error: null,
      }));
    }
    scopeSocket.current?.();
    void refresh();
  }, [audience, ownerKey, current, refresh]);

  const preferenceRevision = useNotificationPreferencesStore(
    (state) => state.revision,
  );
  const priorRevision = useRef(preferenceRevision);
  useEffect(() => {
    if (priorRevision.current !== preferenceRevision) {
      priorRevision.current = preferenceRevision;
      refreshSoon.current?.();
    }
  }, [preferenceRevision]);
  return {
    ownerKey,
    current,
    refresh,
    announceChange: () => {
      crossTab.current?.postMessage("changed");
    },
  };
}
