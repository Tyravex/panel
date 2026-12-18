import { useEffect, useState } from "react";
import { Bell, Eye, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  isNotificationQuietTime,
  NOTIFICATION_SEVERITIES,
  type NotificationSeverity,
  type ResolvedNotificationPreferences,
} from "@shared/types";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
export function NotificationPreview({
  value,
}: {
  value: ResolvedNotificationPreferences | null;
}) {
  const { t } = useTranslation(),
    tr = (key: string) =>
      t(`userSettings.notificationPreferences.experience.${key}`);
  const [view, setView] = useState<"toast" | "inbox" | "email" | "discord">(
    "toast",
  );
  const [severity, setSeverity] = useState<NotificationSeverity>("warning");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const privacy = usePrivacyMode((state) => state.enabled),
    hidden = view === "toast" && (value?.hideContent || privacy);
  return (
    <aside className="h-fit min-w-0 space-y-3 rounded-2xl border border-border-subtle bg-surface p-4 xl:sticky xl:top-20">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Eye size={16} aria-hidden="true" />
        {tr("preview.title")}
      </h2>
      <p className="text-xs leading-5 text-text-secondary">
        {tr("preview.help")}
      </p>
      <div
        role="group"
        aria-label={tr("preview.view")}
        className="flex flex-wrap gap-1"
      >
        {(["toast", "inbox", "email", "discord"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`rounded-lg px-2 py-1.5 text-xs ${view === id ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-white/5"}`}
          >
            {tr(`preview.${id}`)}
          </button>
        ))}
      </div>
      <label className="flex items-center justify-between gap-2 text-xs">
        <span>{t("adminSettings.alertManagement.severity")}</span>
        <select
          className="rounded-lg border border-border-subtle bg-background p-1.5"
          value={severity}
          onChange={(event) =>
            setSeverity(event.target.value as NotificationSeverity)
          }
        >
          {NOTIFICATION_SEVERITIES.map((value) => (
            <option key={value} value={value}>
              {t(`Navbar.Notifications.filter_${value}`)}
            </option>
          ))}
        </select>
      </label>
      <div
        className="space-y-2 rounded-xl border border-primary/25 bg-background/60 p-3"
        aria-live="polite"
      >
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <Bell
            size={14}
            className={
              severity === "critical" || severity === "error"
                ? "text-status-danger"
                : severity === "success"
                  ? "text-status-success"
                  : severity === "warning"
                    ? "text-status-warning"
                    : "text-primary"
            }
            aria-hidden="true"
          />
          <span>
            {tr(
              view === "email" || view === "discord"
                ? "preview.emailTitle"
                : "preview.sampleTitle",
            )}
          </span>
        </div>
        {!hidden && (
          <>
            <p className="text-xs font-medium">
              {view === "email" || view === "discord"
                ? tr("preview.emailBody")
                : value?.hideServiceName
                  ? tr("preview.hiddenResource")
                  : tr("preview.sampleResource")}
            </p>
            <p className="text-xs leading-5 text-text-secondary">
              {tr(
                view === "email" || view === "discord"
                  ? "preview.emailLink"
                  : "preview.sampleBody",
              )}
            </p>
          </>
        )}
        {hidden && (
          <p className="text-xs text-text-secondary">{tr("preview.hidden")}</p>
        )}
        {view === "inbox" && (
          <span className="inline-flex items-center gap-1 rounded-md border border-border-subtle px-1.5 py-0.5 text-[10px] text-text-secondary">
            <ShieldCheck size={11} />
            {tr("preview.administrative")}
          </span>
        )}
      </div>
      {value && isNotificationQuietTime(value.quietHours, new Date(now)) && (
        <p className="text-xs text-status-warning">{tr("quiet.active")}</p>
      )}
      <p className="text-xs leading-5 text-text-secondary">
        {tr("preview.noSend")}
      </p>
    </aside>
  );
}
