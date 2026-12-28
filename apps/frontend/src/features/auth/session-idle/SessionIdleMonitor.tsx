import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SessionIdleWarning } from "./SessionIdleWarning";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import { expireSession } from "../model/expireSession";
import { isUserActivity } from "./sessionActivity";
import {
  loadSessionIdle,
  touchSessionIdle,
  sessionIdleKey,
  sessionIdleChanged,
  sessionIdleDeadline,
  mergeSessionIdle,
  type SessionIdlePolicy,
} from "./sessionIdle.api";

export function SessionIdleMonitor() {
  const userId = useAuthStore((state) => state.user?.id);
  const version = useAuthStore((state) => state.sessionVersion);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: sessionIdleKey(userId, version),
    queryFn: ({ signal }) =>
      loadSessionIdle(signal, () =>
        client.getQueryData(sessionIdleKey(userId, version)),
      ),
    enabled: !!userId,
    staleTime: 30000,
    refetchInterval: (query) => (query.state.error ? false : 60000),
  });

  const [busy, setBusy] = useState(false);

  const deadline = useRef<number | null>(null);
  const pending = useRef(false);
  const announce = useRef<(policy: SessionIdlePolicy) => void>(() => {});
  const [failed, setFailed] = useScopedState([userId, version], false);
  const [remaining, setRemaining] = useScopedState<number | null>(
    [userId, version],
    null,
  );
  useEffect(() => {
    deadline.current = query.data ? sessionIdleDeadline(query.data) : null;
  }, [query.data, userId, version]);
  const current = useCallback(
    () =>
      useAuthStore.getState().user?.id === userId &&
      useAuthStore.getState().sessionVersion === version,
    [userId, version],
  );
  const touch = useCallback(async () => {
    if (pending.current || !userId || !current()) return;
    pending.current = true;
    setBusy(true);
    try {
      const policy = await touchSessionIdle();
      if (!current()) return;
      client.setQueryData(sessionIdleKey(userId, version), policy);
      announce.current(policy);
      setFailed(false);
    } catch {
      if (current()) setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [client, current, setFailed, userId, version]);
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let dirty = false;
    let lastPost = 0;
    const key = `tyravex:session-activity:${userId}`;
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(key)
        : null;
    const publish = (policy: SessionIdlePolicy) => {
      const message = { policy, sentAt: Date.now() };
      channel?.postMessage(message);
      try {
        localStorage.setItem(key, JSON.stringify(message));
      } catch {
        /* BroadcastChannel works without storage. */
      }
    };
    announce.current = publish;
    const receive = (raw: unknown) => {
      if (!current() || !raw || typeof raw !== "object") return;
      const value = raw as { policy?: SessionIdlePolicy; sentAt?: number };
      const policy = value.policy;
      if (
        !policy ||
        !Number.isFinite(value.sentAt) ||
        Math.abs(Date.now() - (value.sentAt ?? 0)) > 30000 ||
        ![null, 15, 30, 60, 240].includes(policy.minutes) ||
        ![policy.lastActivityAt, policy.expiresAt, policy.serverTime].every(
          (date) => Number.isFinite(Date.parse(date)),
        )
      )
        return;
      client.setQueryData(
        sessionIdleKey(userId, version),
        (previous: SessionIdlePolicy | undefined) =>
          mergeSessionIdle(previous, policy),
      );
    };
    if (channel) channel.onmessage = (event) => receive(event.data);
    const storage = (event: StorageEvent) => {
      if (event.key === key && event.newValue)
        try {
          receive(JSON.parse(event.newValue));
        } catch {
          /* Ignore malformed cross-tab messages. */
        }
    };
    const activity = (event: Event) => {
      if (!isUserActivity(event, document.visibilityState)) return;
      dirty = true;
      const target = deadline.current;
      if (
        target !== null &&
        target > Date.now() &&
        target - Date.now() <= 60000 &&
        !pending.current
      ) {
        dirty = false;
        lastPost = Date.now();
        void touch();
      }
    };
    const changed = () => {
      const policy = client.getQueryData<SessionIdlePolicy>(
        sessionIdleKey(userId, version),
      );
      if (policy) publish(policy);
    };
    const visible = () => {
      if (document.visibilityState === "visible")
        void client.invalidateQueries({
          queryKey: sessionIdleKey(userId, version),
        });
    };
    const timer = window.setInterval(() => {
      if (!current() || stopped) return;
      const target = deadline.current;
      if (target === null) {
        setRemaining(null);
        dirty = false;
        return;
      }
      const left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        // Let an explicit extension finish; the server still enforces expiration.
        if (pending.current) return;
        stopped = true;
        expireSession();
        void api.post("/auth/logout").catch(() => {});
        return;
      }
      if (dirty && Date.now() - lastPost >= 15000 && !pending.current) {
        dirty = false;
        lastPost = Date.now();
        void touch();
      }
    }, 1000);
    for (const event of [
      "pointerdown",
      "pointermove",
      "keydown",
      "wheel",
      "touchstart",
    ])
      window.addEventListener(event, activity, { passive: true });
    window.addEventListener("storage", storage);
    window.addEventListener(sessionIdleChanged, changed);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      channel?.close();
      announce.current = () => {};
      for (const event of [
        "pointerdown",
        "pointermove",
        "keydown",
        "wheel",
        "touchstart",
      ])
        window.removeEventListener(event, activity);
      window.removeEventListener("storage", storage);
      window.removeEventListener(sessionIdleChanged, changed);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [userId, version, client, current, touch, setRemaining]);
  if (!userId || remaining === null || remaining > 60) return null;
  return (
    <SessionIdleWarning
      remaining={remaining}
      busy={busy}
      failed={failed}
      onStay={() => {
        void touch();
      }}
    />
  );
}
