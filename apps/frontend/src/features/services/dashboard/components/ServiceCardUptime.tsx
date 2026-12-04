import { Clock3 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceCardMetrics } from "@shared/types";
import type { ServicePowerState } from "../../lifecycle/lib/servicePowerState";

export function ServiceCardUptime({
  metrics,
  state,
}: {
  metrics?: ServiceCardMetrics;
  state: ServicePowerState;
}) {
  const { t } = useTranslation();
  const start = Date.parse(metrics?.startedAt ?? ""),
    observed = Date.parse(metrics?.observedAt ?? "");
  const valid =
    state === "running" &&
    metrics?.running === true &&
    Number.isFinite(start) &&
    Number.isFinite(observed) &&
    start > 0 &&
    observed >= start;
  const minutes = valid ? Math.floor((observed - start) / 60000) : 0;
  const days = Math.floor(minutes / 1440),
    hours = Math.floor((minutes % 1440) / 60),
    remaining = minutes % 60;
  const duration =
    minutes < 1
      ? t("dashboard.cards.uptimeLessMinute")
      : [
          days ? t("dashboard.cards.uptimeDays", { count: days }) : null,
          hours ? t("dashboard.cards.uptimeHours", { count: hours }) : null,
          t("dashboard.cards.uptimeMinutes", { count: remaining }),
        ]
          .filter(Boolean)
          .join(" ");
  return (
    <div className="min-w-0 space-y-1" aria-label={t("dashboard.cards.uptime")}>
      <p className="flex items-center gap-2 text-xs text-text-secondary">
        <Clock3 size={16} aria-hidden="true" />
        {t("dashboard.cards.uptime")}
      </p>
      <p className="text-lg font-semibold tabular-nums text-text-primary">
        {valid ? duration : "—"}
      </p>
    </div>
  );
}
