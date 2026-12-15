import { CalendarClock } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PanelUpdateSettings } from "@shared/types";
import { scheduleSegments } from "../../model/schedule-preview";
import { UpdateSurface } from "../UpdateSurface";
export function UpdateSchedulePreview({
  settings,
}: {
  settings: PanelUpdateSettings;
}) {
  const { t, i18n } = useTranslation();
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    weekday: "short",
    timeZone: "UTC",
  });
  return (
    <UpdateSurface
      title={t("panelUpdates.workspace.schedulePreview")}
      icon={CalendarClock}
    >
      <p className="text-xs leading-6 text-text-secondary">
        {t("panelUpdates.workspace.scheduleHelp")}
      </p>
      <div className="ml-12 flex justify-between text-[11px] text-text-secondary">
        {["00:00", "06:00", "12:00", "18:00", "24:00"].map((hour) => (
          <span key={hour}>{hour}</span>
        ))}
      </div>
      <ol className="space-y-3">
        {[1, 2, 3, 4, 5, 6, 0].map((day) => (
          <li key={day} className="flex items-center gap-3 text-xs">
            <abbr
              title={t(`panelUpdates.days.${day}`)}
              className="w-9 shrink-0 text-text-secondary no-underline"
            >
              {weekday.format(new Date(Date.UTC(2026, 0, 4 + day)))}
            </abbr>
            <div
              aria-label={`${t(`panelUpdates.days.${day}`)}: ${settings.windowStart}–${settings.windowEnd}`}
              className="relative h-4 flex-1 overflow-hidden rounded-full border border-border-subtle bg-background"
            >
              {scheduleSegments(settings, day).map((part, index) => (
                <span
                  key={index}
                  className="absolute inset-y-0 rounded-full bg-primary/80"
                  style={{ left: `${part.start}%`, width: `${part.width}%` }}
                />
              ))}
            </div>
          </li>
        ))}
      </ol>
      <p className="break-words text-xs text-text-secondary">
        {settings.timeZone} ·{" "}
        {settings.automaticInstall
          ? t("panelUpdates.enabled")
          : t("panelUpdates.workspace.scheduleInactive")}
      </p>
    </UpdateSurface>
  );
}
