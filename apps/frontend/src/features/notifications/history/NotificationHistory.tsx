import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { NotificationAudience } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { formStyles } from "@/shared/ui/form/styles";
import { useNotificationStore } from "../model/notifications.store";
import { getNotificationHistory } from "../api/history.api";
import { markNotificationBatch } from "../api/notifications.api";
import {
  emptyNotificationFilters,
  type NotificationFiltersValue,
} from "../lib/notificationEntries";
import {
  canDisplayNotification,
  notificationContext,
} from "../lib/notificationContext";
import { NotificationFilters } from "../components/NotificationFilters";
import { NotificationTimeline } from "../components/NotificationTimeline";
import {
  notificationPanelContext,
  notificationSettingsPath,
} from "../lib/notificationPanelContext";

export function NotificationHistory() {
  const audience = notificationPanelContext(useLocation().pathname);
  const identity = useAuthStore(
    (state) => `${state.user?.id ?? "guest"}:${state.sessionVersion}`,
  );
  return (
    <NotificationHistoryContent
      key={`${identity}:${audience}`}
      audience={audience}
    />
  );
}

function NotificationHistoryContent({
  audience,
}: {
  audience: NotificationAudience;
}) {
  const { t } = useTranslation(),
    tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const userId = useAuthStore((state) => state.user?.id),
    version = useAuthStore((state) => state.sessionVersion);
  const permissions = useAuthStore((state) => state.user?.permissions);
  const location = useLocation();
  const [filters, setFilters] = useState<NotificationFiltersValue>(() => {
      const params = new URLSearchParams(location.search);
      return {
        ...emptyNotificationFilters,
        status: params.get("status") === "important" ? "important" : "all",
        unreadOnly: params.get("unread") === "1",
      };
    }),
    [debounced, setDebounced] = useState(filters);
  const [cursor, setCursor] = useState<number | undefined>(),
    [previous, setPrevious] = useState<(number | undefined)[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const timeout = setTimeout(() => {
      setCursor(undefined);
      setPrevious([]);
      setDebounced(filters);
    }, 300);
    return () => clearTimeout(timeout);
  }, [filters]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const effective = {
    ...debounced,
    audience: audience === "ADMIN" ? ("admin" as const) : ("personal" as const),
  };
  const query = useQuery({
    queryKey: [
      "notification-history",
      userId,
      version,
      effective,
      cursor,
      permissions,
    ],
    enabled: userId !== undefined,
    retry: false,
    queryFn: ({ signal }) => getNotificationHistory(effective, cursor, signal),
  });
  const rows =
    query.data?.items.filter(
      (item) =>
        canDisplayNotification(item, permissions) &&
        notificationContext(item).audience === audience,
    ) ?? [];
  async function read(ids: number[], read = true) {
    if (busy || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const current = () => {
      const state = useAuthStore.getState();
      return (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === version
      );
    };
    if (!current()) return;
    setBusy(true);
    setError("");
    const items = rows
      .filter((item) => ids.includes(item.id))
      .map((item) => ({ id: item.id, occurrences: item.occurrences ?? 1 }));
    try {
      const readIds = await markNotificationBatch(
        items,
        controller.signal,
        read,
      );
      if (!current()) return;
      const store = useNotificationStore.getState();
      if (read && store.ownerKey === `${userId}:${version}`)
        store.markRead(
          readIds.filter(
            (id) =>
              (store.notifications.find((item) => item.id === id)
                ?.occurrences ?? 1) <=
              (items.find((item) => item.id === id)?.occurrences ?? 1),
          ),
        );
      await query.refetch();
      window.dispatchEvent(new Event("tyravex:notification-refresh"));
    } catch (reason) {
      if (current()) setError(getApiErrorMessage(reason));
    } finally {
      if (current()) setBusy(false);
      if (request.current === controller) request.current = null;
    }
  }
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-5">
      <header className="space-y-2">
        {filters.unreadOnly && (
          <button
            type="button"
            className={formStyles.secondary}
            onClick={() =>
              setFilters((value) => ({ ...value, unreadOnly: false }))
            }
          >
            {tr("management.unreadFilter")}
          </button>
        )}
        <h1 className="text-xl font-bold">
          {tr(
            audience === "ADMIN" ? "context.adminHistoryTitle" : "historyTitle",
          )}
        </h1>
        <p className="text-sm text-text-secondary">
          {tr("context.historyHelp")}
        </p>
        {
          <Link
            to={notificationSettingsPath(audience)}
            className="inline-block text-sm text-primary"
          >
            {tr("settingsTitle")}
          </Link>
        }
      </header>
      <section className={`${formStyles.section} space-y-3`}>
        <NotificationFilters value={filters} onChange={setFilters} dates />
        <button
          type="button"
          className={formStyles.secondary}
          onClick={() => setFilters(emptyNotificationFilters)}
        >
          {tr("center.resetFilters")}
        </button>
      </section>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {error}
        </p>
      )}
      {query.isPending ? (
        <p role="status">{tr("loading")}</p>
      ) : query.isError ? (
        <div role="alert">
          {tr("loadError")}{" "}
          <button className="text-primary" onClick={() => void query.refetch()}>
            {tr("retry")}
          </button>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-border-subtle bg-surface">
            <NotificationTimeline
              notifications={rows}
              now={now}
              pendingIds={[]}
              disabled={busy}
              audience={effective.audience}
              onRead={(_, ids) => read(ids)}
              onUnread={(ids) => read(ids, false)}
              onNavigate={() => {}}
              history
            />
          </div>
          {!rows.length && (
            <p className="text-sm text-text-secondary">{tr("noResults")}</p>
          )}
          <nav
            aria-label={tr("pagination")}
            className="flex items-center justify-between gap-3"
          >
            <button
              className={formStyles.secondary}
              disabled={!previous.length || busy || query.isFetching}
              onClick={() => {
                setCursor(previous[previous.length - 1]);
                setPrevious(previous.slice(0, -1));
              }}
            >
              {tr("previous")}
            </button>
            <span className="text-sm text-text-secondary">
              {tr("page")} {previous.length + 1}
            </span>
            <button
              className={formStyles.secondary}
              disabled={!query.data.nextCursor || busy || query.isFetching}
              onClick={() => {
                setPrevious([...previous, cursor]);
                setCursor(query.data.nextCursor!);
              }}
            >
              {tr("next")}
            </button>
          </nav>
        </>
      )}
    </main>
  );
}
