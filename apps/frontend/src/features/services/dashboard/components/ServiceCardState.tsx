import { LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ServicePowerStatus } from "../../lifecycle/components/ServicePowerStatus";
import type { ServicePowerState } from "../../lifecycle/lib/servicePowerState";

export function ServiceCardState({
  state,
  checking,
  refreshing,
}: {
  state: ServicePowerState;
  checking: boolean;
  refreshing: boolean;
}) {
  const { t } = useTranslation();
  if (checking)
    return (
      <span
        role="status"
        className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface/80 px-3 py-1.5 text-xs font-semibold text-text-secondary"
      >
        <LoaderCircle
          size={12}
          className="animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        {t("dashboard.cards.checking")}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-2">
      <ServicePowerStatus state={state} />
      {refreshing && (
        <LoaderCircle
          size={13}
          className="animate-spin text-text-secondary motion-reduce:animate-none"
          aria-label={t("dashboard.cards.refreshing")}
        />
      )}
    </span>
  );
}
