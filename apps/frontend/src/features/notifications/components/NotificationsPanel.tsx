import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCheck,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  SlidersHorizontal,
  Settings2,
  ArrowRight,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { NotificationAudience } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { useNotifications } from "../hooks/useNotifications";
import { notificationPresentation } from "../lib/notificationPresentation";
import {
  highestNotificationSeverity,
  notificationStatusClasses,
} from "../lib/notificationStatus";
import {
  emptyNotificationFilters,
  filterNotifications,
} from "../lib/notificationEntries";
import {
  canDisplayNotification,
  notificationContext,
} from "../lib/notificationContext";
import { NotificationTimeline } from "./NotificationTimeline";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { NotificationFilters } from "./NotificationFilters";
import {
  notificationHistoryPath,
  notificationSettingsPath,
} from "../lib/notificationPanelContext";

type NotificationsState = ReturnType<typeof useNotifications>;
export function NotificationsPanel({
  state,
  headingId,
  onClose,
  audience = "PERSONAL",
}: {
  state: NotificationsState;
  audience?: NotificationAudience;
  headingId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t(`Navbar.Notifications.${key}`);
  const permissions = useAuthStore((value) => value.user?.permissions);
  const [limit, setLimit] = useState(30);
  const [now, setNow] = useState(Date.now);
  const [filters, setFilters] = useState(emptyNotificationFilters);
  const unreadOnly = filters.status === "unread";
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const accessible = useMemo(
    () =>
      state.notifications.filter(
        (item) =>
          canDisplayNotification(item, permissions) &&
          notificationContext(item).audience === audience,
      ),
    [state.notifications, permissions, audience],
  );
  const unread = accessible.filter((item) => !item.read);
  const unreadCount = state.unread;
  const severity = highestNotificationSeverity(
    unread.map((item) => notificationPresentation(item).severity),
  );
  const filtered = filterNotifications(accessible, {
    ...filters,
    audience: audience === "ADMIN" ? "admin" : "personal",
  });
  const visible = filtered.slice(0, limit);
  const visibleUnread = visible
    .filter((item) => !item.read)
    .map((item) => item.id);
  const connectionLabel = label(
    state.connection === "live"
      ? "live"
      : state.connection === "offline"
        ? "offline"
        : "connecting",
  );
  return (
    <>
      <header className="space-y-3 border-b border-border-subtle p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl border p-2.5 ${unread.length ? notificationStatusClasses[severity].icon : "border-border-subtle text-text-secondary"}`}
            >
              <Bell size={19} aria-hidden="true" />
            </div>
            <div>
              <h2 id={headingId} className="font-semibold text-text-primary">
                {label(audience === "ADMIN" ? "context.adminTitle" : "title")}
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                {unreadCount === null
                  ? label("context.waiting")
                  : unreadCount
                    ? t("Navbar.Notifications.unreadCount", {
                        count: unreadCount,
                      })
                    : label("caughtUp")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {
              <Link
                to={notificationSettingsPath(audience)}
                onClick={onClose}
                aria-label={label("settingsTitle")}
                title={label("settingsTitle")}
                className="rounded-lg p-1.5 text-text-secondary hover:bg-white/5 hover:text-primary"
              >
                <Settings2 size={16} aria-hidden="true" />
              </Link>
            }
            <button
              type="button"
              data-notification-close
              aria-label={label("close")}
              onClick={onClose}
              className="rounded-lg p-1.5 text-text-secondary hover:bg-white/5 hover:text-text-primary"
            >
              <X size={17} />
            </button>
          </div>
        </div>
        <input
          type="search"
          aria-label={label("search")}
          placeholder={label("search")}
          value={filters.q}
          onChange={(event) => {
            setFilters({ ...filters, q: event.target.value });
            setLimit(30);
          }}
          className="w-full rounded-lg border border-border-subtle bg-background px-3 py-2 text-xs"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label={label("filter")}
            className="flex items-center gap-1"
          >
            {(["all", "unread", "important"] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filters.status === status}
                onClick={() => {
                  setFilters({ ...filters, status });
                  setLimit(30);
                }}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-medium ${filters.status === status ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5"}`}
              >
                {label(status === "important" ? "context.errors" : status)}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={
              !visibleUnread.length ||
              state.loading ||
              state.markingAll ||
              !!state.pendingIds.length
            }
            onClick={() => void state.markAllAsReadHandler(visibleUnread)}
            title={label("center.markVisibleHelp")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {state.markingAll ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <CheckCheck size={15} />
            )}
            {label("markAll")}
          </button>
        </div>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-xs text-text-secondary hover:text-text-primary">
            <SlidersHorizontal size={13} aria-hidden="true" />
            {label("center.filters")}
          </summary>
          <div className="mt-3">
            <NotificationFilters
              value={filters}
              search={false}
              onChange={(value) => {
                setFilters(value);
                setLimit(30);
              }}
            />
          </div>
        </details>
      </header>
      {state.error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-border-subtle bg-rose-400/5 px-4 py-3 text-xs text-rose-300"
        >
          <p>{label(state.error === "load" ? "loadError" : "readError")}</p>
          <button
            type="button"
            disabled={state.loading}
            onClick={() => void state.refresh()}
            className="shrink-0 font-semibold underline"
          >
            {label(state.error === "load" ? "retry" : "refresh")}
          </button>
        </div>
      )}
      <div
        className="min-h-24 flex-1 overflow-y-auto overscroll-contain"
        aria-busy={state.loading}
      >
        {state.loading && !accessible.length ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 p-10 text-sm text-text-secondary"
          >
            <LoaderCircle size={18} className="animate-spin" />
            {label("loading")}
          </div>
        ) : visible.length ? (
          <NotificationTimeline
            notifications={visible}
            now={now}
            pendingIds={state.pendingIds}
            disabled={state.markingAll}
            audience={audience === "ADMIN" ? "admin" : "personal"}
            onRead={async (notification, ids) => {
              if (ids.length > 1) await state.markAllAsReadHandler(ids);
              else if (ids.length) await state.markAsReadHandler(ids[0]);
            }}
            onNavigate={onClose}
            onUnread={state.markAsUnreadHandler}
          />
        ) : (
          !state.error && (
            <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
              <div className="rounded-2xl border border-border-subtle bg-white/[0.03] p-4 text-primary">
                {unreadOnly ? (
                  <CheckCircle2 size={26} />
                ) : (
                  <BellOff size={26} />
                )}
              </div>
              <p className="text-sm font-semibold">
                {label(unreadOnly ? "caughtUp" : "noNotifications")}
              </p>
              <p className="max-w-xs text-xs leading-5 text-text-secondary">
                {label(unreadOnly ? "caughtUpDescription" : "emptyDescription")}
              </p>
            </div>
          )
        )}
        {filtered.length > limit && (
          <button
            type="button"
            onClick={() => setLimit(limit + 30)}
            className="w-full border-t border-border-subtle px-4 py-3 text-xs font-medium text-primary hover:bg-white/5"
          >
            {label("showMore")}
          </button>
        )}
      </div>
      <footer className="border-t border-border-subtle bg-background/25 px-4 py-2.5 text-[11px] text-text-secondary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to={notificationHistoryPath(audience)}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 font-medium text-primary"
          >
            {label("historyTitle")}
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
          <div className="flex items-center gap-2">
            <span
              title={connectionLabel}
              className="inline-flex min-w-0 items-center gap-1.5"
            >
              <span
                className={`size-1.5 rounded-full ${state.connection === "live" ? "bg-emerald-400" : state.connection === "offline" ? "bg-amber-400" : "bg-slate-500"}`}
              />
              <span className="max-w-28 truncate">{connectionLabel}</span>
            </span>
            <button
              type="button"
              disabled={state.loading}
              onClick={() => void state.refresh()}
              aria-label={label("refresh")}
              title={label("refresh")}
              className="inline-flex items-center rounded p-1 hover:text-text-primary focus-visible:outline focus-visible:outline-primary disabled:opacity-40"
            >
              <RefreshCw
                size={12}
                className={state.loading ? "animate-spin" : ""}
              />
            </button>
            <InfoTip label={label("timeline.inboxHelp")}>
              <p>{label("center.recentOnly")}</p>
              <p className="mt-1">{label("context.countHelp")}</p>
              {state.summaryStale && (
                <p className="mt-1">{label("context.stale")}</p>
              )}
            </InfoTip>
          </div>
        </div>
      </footer>
    </>
  );
}
