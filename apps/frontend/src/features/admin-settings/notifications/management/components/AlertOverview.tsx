import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  defaultAlertManagement,
  type AlertSettings,
  type AlertManagementState,
  type SystemAlertEvent,
} from "@shared/types";
import { ToggleSwitch } from "@/shared/ui/form/ToggleSwitch";
import { ConfigurationFields } from "../../../system/components/ConfigurationFields";
import { AlertTestAction } from "../../AlertTestAction";
import { alertEventField, alertRuleDefaults } from "../lib/alertRuleDefaults";
import { AlertMonitoringRules } from "./AlertMonitoringRules";

export function AlertOverview({
  settings,
  state,
  disabled,
  onChange,
  onConfigure,
}: {
  settings: AlertSettings;
  state?: AlertManagementState;
  disabled: boolean;
  onChange(field: string, value: unknown): void;
  onConfigure(event: SystemAlertEvent): void;
}) {
  const { t } = useTranslation();
  const management = settings.management ?? defaultAlertManagement();
  const toggleRule = (event: SystemAlertEvent, enabled: boolean) => {
    const rule =
      management.rules.find((item) => item.event === event) ??
      alertRuleDefaults(event, settings);
    onChange("management", {
      ...management,
      rules: [
        ...management.rules.filter((item) => item.event !== event),
        { ...rule, enabled },
      ],
    });
    const field = alertEventField[event];
    if (typeof settings[field] === "boolean") onChange(field, enabled);
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface p-3">
        <span className="rounded-lg bg-primary/10 p-2 text-primary">
          <Bell size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">
            {t("adminSettings.configuration.sections.alerts")}
          </h3>
          <p className="mt-1 text-xs text-text-secondary">
            {t("adminSettings.changePreview.alertsEnabledHelp")}
          </p>
        </div>
        <span
          className={`text-xs ${settings.enabled ? "text-status-success" : "text-status-danger"}`}
        >
          {t(
            settings.enabled
              ? "adminSettings.overview.enabled"
              : "adminSettings.overview.disabled",
          )}
        </span>
        <ToggleSwitch
          label={t("adminSettings.configuration.fields.enabled")}
          checked={settings.enabled}
          disabled={disabled}
          onChange={(value) => onChange("enabled", value)}
        />
      </div>
      {!settings.enabled && (
        <p className="rounded-lg border border-status-warning/20 bg-status-warning/5 p-3 text-xs text-status-warning">
          {t("adminSettings.workspace.alertsPaused")}
        </p>
      )}
      <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
        {[
          ["activeIncidents", state?.activeIncidents],
          [
            "recipientGroups",
            management.groups.filter((group) => group.enabled).length,
          ],
          ["deliveryErrors", state?.deliveryErrorsLastDay],
        ].map(([key, count]) => (
          <div
            key={key}
            className="rounded-xl border border-border-subtle bg-surface p-3"
          >
            <p className="text-xs text-text-secondary">
              {t(`adminSettings.alertManagement.${key}`)}
            </p>
            <p className="mt-1 text-xl font-semibold">{count ?? "—"}</p>
          </div>
        ))}
      </div>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">
          {t("adminSettings.changePreview.generalSettings")}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border-subtle bg-surface p-3 [&>fieldset]:grid-cols-1">
            <ConfigurationFields
              value={{
                repeatIntervalMinutes: settings.repeatIntervalMinutes ?? 60,
              }}
              fields={["repeatIntervalMinutes"]}
              disabled={disabled}
              onChange={onChange}
            />
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface p-3">
            <div className="flex-1">
              <p className="text-xs font-medium">
                {t("adminSettings.configuration.fields.notifyRecovery")}
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                {t("adminSettings.changePreview.recoveryHelp")}
              </p>
            </div>
            <ToggleSwitch
              label={t("adminSettings.configuration.fields.notifyRecovery")}
              checked={settings.notifyRecovery ?? true}
              disabled={disabled}
              onChange={(value) => onChange("notifyRecovery", value)}
            />
          </div>
        </div>
      </section>
      <AlertMonitoringRules
        settings={settings}
        disabled={disabled}
        onToggle={toggleRule}
        onConfigure={onConfigure}
      />
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
        {!disabled && <AlertTestAction />}
        <p className="max-w-lg text-xs text-text-secondary">
          {t("adminSettings.changePreview.draftHelp")}
        </p>
      </footer>
    </div>
  );
}
