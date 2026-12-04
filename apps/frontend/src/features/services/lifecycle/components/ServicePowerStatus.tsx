import { useTranslation } from "react-i18next";
import type { ServicePowerState } from "../lib/servicePowerState";

export function ServicePowerStatus({ state }: { state: ServicePowerState }) {
  const { t } = useTranslation();
  const color =
    state === "running"
      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
      : state === "stopped"
        ? "border-rose-400/30 bg-rose-400/10 text-rose-300"
        : state === "unknown"
          ? "border-border-subtle bg-surface/80 text-text-secondary"
          : "border-amber-400/30 bg-amber-400/10 text-amber-200";
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${color}`}
    >
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full bg-current ${["starting", "stopping", "restarting"].includes(state) ? "animate-pulse" : ""}`}
      />
      {t(`services.power.states.${state}`)}
    </span>
  );
}
