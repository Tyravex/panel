import { useId, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Info,
  Package,
  UserPlus,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Notification } from "../model/notifications.store";
import type { NotificationAudienceFilter } from "../lib/notificationEntries";
import {
  notificationPresentation,
  notificationTime,
} from "../lib/notificationPresentation";
import { notificationStatusClasses } from "../lib/notificationStatus";
import {
  notificationContext,
  notificationInstant,
} from "../lib/notificationContext";
import { NotificationItemActions } from "./NotificationItemActions";
import { NotificationItemDetails } from "./NotificationItemDetails";

export function NotificationItem({
  notification,
  now,
  pending,
  disabled,
  onRead,
  onUnread,
  onNavigate,
  groupCount = 1,
  history = false,
  audience = "all",
}: {
  notification: Notification;
  now: number;
  pending: boolean;
  disabled: boolean;
  onRead: (id: number) => Promise<void>;
  onUnread?: () => Promise<void>;
  onNavigate: () => void;
  groupCount?: number;
  history?: boolean;
  audience?: NotificationAudienceFilter;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const presentation = notificationPresentation(notification);
  const context = notificationContext(notification);
  const colors = notificationStatusClasses[presentation.severity];
  const Icon =
    presentation.kind === "installation"
      ? Package
      : presentation.kind === "invitation"
        ? UserPlus
        : presentation.severity === "success"
          ? CheckCircle2
          : presentation.severity === "warning" ||
              presentation.severity === "error" ||
              presentation.severity === "critical"
            ? AlertTriangle
            : presentation.severity === "info"
              ? Info
              : Bell;
  const timestamp = history
    ? notification.createdAt
    : notificationInstant(notification);
  const locale = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const time = notificationTime(timestamp, locale, now);
  const translate = (key: string) =>
    presentation.namespace ? t(key, { ns: presentation.namespace }) : tr(key);
  const content = presentation.descriptionKey
    ? translate(presentation.descriptionKey)
    : notification.content;
  // Structured events already have a localized outcome; expose that instead of a generic system heading.
  const title =
    ["systemTitle", "runtimeTitle"].includes(presentation.titleKey) &&
    presentation.descriptionKey
      ? content
      : presentation.action
        ? `${tr(`action_${presentation.action}`)} · ${tr(`status_${presentation.status}`)}`
        : translate(presentation.titleKey);
  const resourceName = context.resourceName || presentation.serviceName;
  const resourceId = context.resourceId || presentation.serviceId;
  const openLabel = presentation.namespace
    ? t("open", { ns: presentation.namespace })
    : tr(
        context.audience === "ADMIN"
          ? "center.openAdministration"
          : presentation.action
            ? "openScheduleHistory"
            : "openService",
      );
  const navigate = () => {
    if (!notification.read && !disabled && !pending)
      void onRead(notification.id);
    onNavigate();
  };
  return (
    <li className="grid min-w-0 grid-cols-[44px_minmax(0,1fr)] gap-3">
      <div className="relative border-r border-border-subtle pr-2 pt-3 text-right">
        <time
          dateTime={timestamp}
          title={time.full}
          className="text-[10px] tabular-nums text-text-secondary"
        >
          {new Date(timestamp).toLocaleTimeString(locale, {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })}
        </time>
        <span
          aria-hidden="true"
          className={`absolute -right-[4px] top-[19px] size-[7px] rounded-full ring-[3px] ring-surface ${colors.badge}`}
        />
      </div>
      <article
        className={`min-w-0 rounded-xl border p-2.5 ${notification.read ? "border-transparent bg-background/25" : "border-primary/15 bg-primary/[0.05]"}`}
      >
        <div className="flex min-w-0 items-start gap-1">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded(!expanded)}
            className="flex min-w-0 flex-1 items-start gap-2 rounded-lg text-left focus-visible:outline focus-visible:outline-primary"
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-lg border ${colors.icon}`}
            >
              <Icon size={15} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span
                className={`${expanded ? "block" : "line-clamp-2"} break-words text-xs leading-5 ${notification.read ? "font-medium text-text-secondary" : "font-semibold text-text-primary"}`}
              >
                {title}
              </span>
              {resourceName && (
                <span
                  className="block min-w-0 truncate text-xs text-text-secondary"
                  title={resourceName}
                >
                  <span>{resourceName}</span>
                  {resourceId && resourceId !== resourceName && (
                    <span
                      title={resourceId}
                      className="ml-1 font-mono text-[10px] opacity-70"
                    >
                      —{" "}
                      {resourceId.length > 12
                        ? `${resourceId.slice(0, 8)}…${resourceId.slice(-4)}`
                        : resourceId}
                    </span>
                  )}
                </span>
              )}
              {presentation.scheduleName && (
                <span className="block truncate text-[11px] text-text-secondary">
                  {presentation.scheduleName}
                </span>
              )}
              {!expanded && content !== title && !presentation.action && (
                <span className="line-clamp-2 break-words text-xs leading-5 text-text-secondary">
                  {content}
                </span>
              )}
            </span>
            <ChevronDown
              size={12}
              aria-hidden="true"
              className={`mt-1 shrink-0 text-text-secondary transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </button>
          <NotificationItemActions
            title={title}
            read={notification.read}
            pending={pending}
            disabled={disabled}
            expanded={expanded}
            href={presentation.href}
            openLabel={openLabel}
            onRead={() => void onRead(notification.id)}
            onUnread={onUnread ? () => void onUnread() : undefined}
            onDetails={() => setExpanded(!expanded)}
            onNavigate={navigate}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] text-text-secondary">
          {!notification.read && (
            <span
              aria-label={tr("unread")}
              className="size-1.5 rounded-full bg-primary"
            />
          )}
          <span>{tr(`center.category.${context.category}`)}</span>
          {audience === "all" && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {tr(
                  `center.audience.${context.audience === "ADMIN" ? "admin" : "personal"}`,
                )}
              </span>
            </>
          )}
          {notification.resolvedAt && (
            <span className="text-status-success">
              · {tr("center.resolved")}
            </span>
          )}
          {groupCount > 1 && (
            <span className="ml-auto rounded bg-primary/10 px-1.5 text-primary">
              {t("Navbar.Notifications.repeated", { count: groupCount })}
            </span>
          )}
        </div>
        {expanded && (
          <NotificationItemDetails
            id={detailsId}
            notification={notification}
            content={content === title ? "" : content}
            resourceId={resourceId}
            href={presentation.href}
            openLabel={openLabel}
            onNavigate={navigate}
            now={now}
          />
        )}
      </article>
    </li>
  );
}
