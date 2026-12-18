import {
  Server,
  ListChecks,
  Archive,
  Mail,
  HardDrive,
  ShieldCheck,
  Database,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AlertSettings, SystemAlertEvent } from "@shared/types";
import { ToggleSwitch } from "@/shared/ui/form/ToggleSwitch";
import { alertEventField, alertRuleDefaults } from "../lib/alertRuleDefaults";

const rules: { event: SystemAlertEvent; icon: LucideIcon }[] = [
  { event: "nodeOffline", icon: Server },
  { event: "jobFailed", icon: ListChecks },
  { event: "backupFailed", icon: Archive },
  { event: "smtpFailed", icon: Mail },
  { event: "diskLow", icon: HardDrive },
  { event: "certificateExpiring", icon: ShieldCheck },
  { event: "backupStorageLow", icon: Database },
];

export function AlertMonitoringRules({
  settings,
  disabled = false,
  onToggle,
  onConfigure,
}: {
  settings: AlertSettings;
  disabled?: boolean;
  onToggle?(event: SystemAlertEvent, enabled: boolean): void;
  onConfigure?(event: SystemAlertEvent): void;
}) {
  const { t } = useTranslation();
  return (
    <section
      className="space-y-2"
      aria-label={t("adminSettings.changePreview.monitoringRules")}
    >
      <h3 className="text-sm font-semibold">
        {t("adminSettings.changePreview.monitoringRules")}
      </h3>
      <ul className="space-y-2">
        {rules.map(({ event, icon: Icon }) => {
          const rule =
            settings.management?.rules.find((item) => item.event === event) ??
            alertRuleDefaults(event, settings);
          const field = alertEventField[event];
          const enabled =
            rule.enabled &&
            (typeof settings[field] !== "boolean" || settings[field]);
          const name = t(`adminSettings.configuration.fields.${field}`);
          const condition =
            event === "nodeOffline"
              ? t("adminSettings.workspace.afterMinutes", {
                  count: settings.offlineMinutes,
                })
              : event === "diskLow"
                ? t("adminSettings.workspace.belowPercent", {
                    value: settings.minFreeDiskPercent,
                  })
                : event === "certificateExpiring"
                  ? t("adminSettings.workspace.withinDays", {
                      count: settings.certificateWarningDays,
                    })
                  : event === "backupStorageLow"
                    ? t("adminSettings.workspace.abovePercent", {
                        value: settings.backupStorageWarningPercent,
                      })
                    : t("adminSettings.workspace.onFailure");
          const status = !enabled
            ? "adminSettings.overview.disabled"
            : settings.enabled
              ? "adminSettings.overview.enabled"
              : "adminSettings.workspace.configuredPaused";
          return (
            <li
              key={event}
              className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface p-2.5 sm:gap-3"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon size={16} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium">{name}</p>
                <p className="mt-0.5 text-xs text-text-secondary">
                  {condition}
                </p>
              </div>
              <span
                className={`text-right text-[11px] ${!enabled ? "text-status-danger" : settings.enabled ? "text-status-success" : "text-status-warning"}`}
              >
                {t(status)}
              </span>
              {onToggle && (
                <ToggleSwitch
                  label={name}
                  checked={enabled}
                  disabled={disabled}
                  onChange={(next) => onToggle(event, next)}
                />
              )}
              {onConfigure && (
                <button
                  type="button"
                  aria-label={t("adminSettings.changePreview.configureRule", {
                    name,
                  })}
                  onClick={() => onConfigure(event)}
                  className="flex min-h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-secondary hover:bg-primary/10 hover:text-primary focus-visible:outline focus-visible:outline-primary"
                >
                  <SlidersHorizontal size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
