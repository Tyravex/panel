import {
  serviceDate,
  serviceNumber,
} from "@/features/services/lib/serviceFormatting";
import { Cpu, HardDrive, MemoryStick, Activity } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";

export interface ServiceResourceReadings {
  memoryBytes?: number | null;
  cpuPercent?: number | null;
  diskBytes?: number | null;
  measuredAt?: string | null;
}
export interface ServiceResourceLimits {
  memoryMb?: number | null;
  cpuPercent?: number | null;
  diskMb?: number | null;
}
const valid = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function ServiceResourceSidebar({
  limits,
  readings,
  compact,
  leading,
  showResources = true,
}: {
  limits: ServiceResourceLimits;
  readings?: ServiceResourceReadings;
  compact: boolean;
  leading?: ReactNode;
  showResources?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const text = (key: string) => t(`services.workspace.resources.${key}`);
  const resources = [
    {
      id: "memory",
      Icon: MemoryStick,
      value: valid(readings?.memoryBytes)
        ? readings.memoryBytes / 1048576
        : null,
      limit: limits.memoryMb,
      suffix: "MiB",
      color: "text-sky-300",
      bar: "bg-sky-400",
    },
    {
      id: "cpu",
      Icon: Cpu,
      value: readings?.cpuPercent,
      limit: limits.cpuPercent,
      suffix: "%",
      color: "text-emerald-300",
      bar: "bg-emerald-400",
    },
    {
      id: "disk",
      Icon: HardDrive,
      value: valid(readings?.diskBytes) ? readings.diskBytes / 1048576 : null,
      limit: limits.diskMb,
      suffix: "MiB",
      color: "text-violet-300",
      bar: "bg-violet-400",
    },
  ];
  return (
    <aside
      aria-label={text("title")}
      className="min-w-0 space-y-3 xl:sticky xl:top-5"
    >
      <div className="flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-text-secondary">
        <Activity size={14} />
        {text("title")}
      </div>
      {leading}
      {showResources && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:grid-cols-1">
          {resources.map(({ id, Icon, value, limit, suffix, color, bar }) => {
            const hasValue = valid(value);
            const percent =
              hasValue && valid(limit) && limit > 0
                ? Math.min(100, (value / limit) * 100)
                : null;
            return (
              <section
                key={id}
                className={`min-w-0 rounded-2xl border border-border-subtle bg-surface ${compact ? "p-3" : "p-3 sm:p-4 xl:p-5"}`}
              >
                <div
                  className={`flex flex-wrap items-center gap-1 text-xs sm:gap-2 sm:text-sm ${color}`}
                >
                  <Icon size={17} aria-hidden="true" />
                  <h3>{text(id)}</h3>
                </div>
                <p
                  className={`mt-3 break-words text-lg font-semibold tabular-nums sm:text-2xl ${compact ? "" : "xl:mt-4 xl:text-3xl"}`}
                >
                  {hasValue ? (
                    `${serviceNumber(value, language, id === "cpu" ? 1 : 0)} ${suffix}`
                  ) : (
                    <span className="text-text-secondary">—</span>
                  )}
                </p>
                <p className="mt-1 text-xs text-text-secondary xl:text-sm">
                  {valid(limit) && limit > 0
                    ? `${text("limit")}: ${limit} ${suffix}`
                    : text("noLimit")}
                </p>
                <div
                  className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/5 xl:h-2"
                  role={percent !== null ? "progressbar" : undefined}
                  aria-label={text(id)}
                  aria-valuenow={percent ?? undefined}
                  aria-valuemin={percent !== null ? 0 : undefined}
                  aria-valuemax={percent !== null ? 100 : undefined}
                >
                  {percent !== null && (
                    <div
                      className={`h-full rounded-full ${bar}`}
                      style={{ width: `${percent}%` }}
                    />
                  )}
                </div>
                {!hasValue && (
                  <p className="mt-2 text-xs text-text-secondary">
                    {text("noData")}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
      {showResources && (
        <p className="px-1 text-xs leading-5 text-text-secondary">
          {readings?.measuredAt
            ? text("lastMeasurement") +
              ": " +
              serviceDate(readings.measuredAt, language)
            : text("waiting")}
        </p>
      )}
    </aside>
  );
}
