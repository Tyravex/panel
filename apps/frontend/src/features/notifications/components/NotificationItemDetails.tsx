import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { Notification } from "../model/notifications.store";
import {
  notificationPresentation,
  notificationTime,
} from "../lib/notificationPresentation";
import { IncidentAcknowledgement } from "./IncidentAcknowledgement";

export function NotificationItemDetails({
  notification,
  content,
  resourceId,
  href,
  openLabel,
  onNavigate,
  now,
  id,
}: {
  notification: Notification;
  content: string;
  resourceId?: string;
  href: string | null;
  openLabel: string;
  onNavigate: () => void;
  now: number;
  id: string;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  useEffect(() => {
    if (copyState === "idle") return;
    const timer = setTimeout(() => setCopyState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [copyState]);
  const presentation = notificationPresentation(notification);
  const locale = i18n.resolvedLanguage ?? i18n.language ?? "en";
  return (
    <div
      id={id}
      className="mt-2 space-y-2 border-t border-border-subtle/60 pt-2 text-xs leading-5 text-text-secondary"
    >
      {content && <p className="whitespace-pre-wrap break-words">{content}</p>}
      {notification.incident && notification.audience === "ADMIN" && (
        <IncidentAcknowledgement incident={notification.incident} />
      )}
      {presentation.errorCode && (
        <p className="break-words text-status-warning">
          {t(`services.live.errors.${presentation.errorCode}`, {
            defaultValue: tr("scheduleReasonUnknown"),
          })}
        </p>
      )}
      {presentation.reference && (
        <p className="break-all font-mono text-[10px]">
          {presentation.reference}
        </p>
      )}
      {resourceId && (
        <div className="flex min-w-0 items-start gap-1.5">
          <span className="shrink-0">ID:</span>
          <code className="min-w-0 flex-1 break-all text-[10px]">
            {resourceId}
          </code>
          <button
            type="button"
            title={tr("timeline.copyId")}
            aria-label={tr("timeline.copyId")}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(resourceId);
                setCopyState("copied");
              } catch {
                setCopyState("failed");
              }
            }}
            className="shrink-0 rounded p-1 hover:bg-white/5 focus-visible:outline focus-visible:outline-primary"
          >
            {copyState === "copied" ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
          </button>
        </div>
      )}
      {copyState !== "idle" && (
        <p role="status">
          {tr(
            copyState === "copied" ? "timeline.copied" : "timeline.copyFailed",
          )}
        </p>
      )}
      <p>
        <time dateTime={notification.createdAt}>
          {notificationTime(notification.createdAt, locale, now).full}
        </time>
      </p>
      {notification.lastOccurredAt &&
        notification.lastOccurredAt !== notification.createdAt && (
          <p>
            {t("Navbar.Notifications.center.lastOccurrence", {
              time: notificationTime(notification.lastOccurredAt, locale, now)
                .full,
            })}
          </p>
        )}
      {notification.relatedNotificationId && (
        <p>
          {t("Navbar.Notifications.center.related", {
            id: notification.relatedNotificationId,
          })}
        </p>
      )}
      {!!notification.reminderCount && (
        <p>
          {t("Navbar.Notifications.management.reminders", {
            count: notification.reminderCount,
          })}
        </p>
      )}
      {notification.supersededById && (
        <p>
          {t("Navbar.Notifications.management.superseded", {
            id: notification.supersededById,
          })}
        </p>
      )}
      {href && (
        <Link
          to={href}
          onClick={onNavigate}
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 px-2.5 py-1.5 font-medium text-primary hover:bg-primary/10"
        >
          {openLabel}
          <ExternalLink size={12} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
