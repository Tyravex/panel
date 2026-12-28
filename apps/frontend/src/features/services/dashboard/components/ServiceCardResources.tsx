import { Cpu, HardDrive, MemoryStick } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceCardMetrics, ServiceSummary } from "@shared/types";
import { serviceNumber, serviceBytes } from "@/entities/service/lib/serviceFormatting";

export function ServiceCardResources({
  service,
  metrics,
}: {
  service: ServiceSummary;
  metrics?: ServiceCardMetrics;
}) {
  const { t, i18n } = useTranslation();
  const valid = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0;
  const rows = [
    {
      key: "memory",
      Icon: MemoryStick,
      value: valid(metrics?.memoryBytes) ? metrics.memoryBytes / 1048576 : null,
      limit: service.memoryMb,
      unit: "MiB",
      color: "text-sky-300",
      bar: "bg-sky-400",
    },
    {
      key: "cpu",
      Icon: Cpu,
      value: metrics?.cpuPercent,
      limit: service.cpuPercent,
      unit: "%",
      color: "text-emerald-300",
      bar: "bg-emerald-400",
    },
    {
      key: "disk",
      Icon: HardDrive,
      value: valid(metrics?.diskBytes) ? metrics.diskBytes / 1048576 : null,
      limit: service.diskMb,
      unit: "MiB",
      color: "text-violet-300",
      bar: "bg-violet-400",
    },
  ];
  return (
    <dl
      className="grid grid-cols-3 gap-3 border-t border-border-subtle pt-4"
      aria-label={t("dashboard.cards.resources")}
    >
      {rows.map(({ key, Icon, value, limit, unit, color, bar }) => {
        const percent =
          valid(value) && valid(limit) && limit > 0
            ? Math.min(100, (value / limit) * 100)
            : null;
        return (
          <div key={key} className="min-w-0 space-y-1.5">
            <dt className={`flex items-center gap-1.5 text-xs ${color}`}>
              <Icon size={14} aria-hidden="true" />
              {t(`services.workspace.resources.${key}`)}
            </dt>
            <dd className="break-words text-sm font-semibold tabular-nums">
              {valid(value)
                ? key === "cpu"
                  ? `${serviceNumber(value, i18n.language, 1)} %`
                  : serviceBytes(value * 1048576, i18n.language)
                : "—"}
            </dd>
            <dd className="break-words text-[11px] text-text-secondary">
              {valid(limit) && limit > 0
                ? t("dashboard.cards.resourceLimit", {
                    value: `${serviceNumber(limit, i18n.language)} ${unit}`,
                  })
                : t("dashboard.cards.noLimit")}
            </dd>
            <div
              className="h-1 overflow-hidden rounded-full bg-white/5"
              role={percent === null ? undefined : "progressbar"}
              aria-label={t(`services.workspace.resources.${key}`)}
              aria-valuemin={percent === null ? undefined : 0}
              aria-valuemax={percent === null ? undefined : 100}
              aria-valuenow={percent ?? undefined}
            >
              {percent !== null && (
                <div
                  className={`h-full rounded-full ${bar}`}
                  style={{ width: `${percent}%` }}
                />
              )}
            </div>
          </div>
        );
      })}
    </dl>
  );
}
