import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SYSTEM_ALERT_EVENTS,
  NOTIFICATION_SEVERITIES,
  type AlertManagementConfiguration,
  type AlertRecipientDirectory,
  type AlertRulePolicy,
  type AlertSettings,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { ConfigurationFields } from "../../../system/components/ConfigurationFields";
import { AlertRecipientEditor } from "./AlertRecipientEditor";
import { AlertChannelMatrix } from "./AlertChannelMatrix";
import { alertEventField, alertRuleDefaults } from "../lib/alertRuleDefaults";

export function AlertRulesEditor({
  value,
  management,
  directory,
  disabled,
  onChange,
  onManagementChange,
  initialSelectedEvent = null,
}: {
  value: AlertSettings;
  management: AlertManagementConfiguration;
  directory: AlertRecipientDirectory | undefined;
  disabled: boolean;
  onChange: (field: string, value: unknown) => void;
  onManagementChange: (value: AlertManagementConfiguration) => void;
  initialSelectedEvent?: (typeof SYSTEM_ALERT_EVENTS)[number] | null;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [selected, setSelected] = useState<
    (typeof SYSTEM_ALERT_EVENTS)[number] | null
  >(initialSelectedEvent);
  const update = (rule: AlertRulePolicy) =>
    onManagementChange({
      ...management,
      rules: [
        ...management.rules.filter((item) => item.event !== rule.event),
        rule,
      ],
    });
  const active = selected
    ? (management.rules.find((rule) => rule.event === selected) ??
      alertRuleDefaults(selected, value))
    : null;
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-border-subtle">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              {[
                "rule",
                "severity",
                "recipients",
                "reminders",
                "state",
                "actions",
              ].map((key) => (
                <th className="p-3" key={key}>
                  {tr(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {SYSTEM_ALERT_EVENTS.map((event) => {
              const rule =
                management.rules.find((item) => item.event === event) ??
                alertRuleDefaults(event, value);
              return (
                <tr key={event}>
                  <th className="p-3 font-medium">
                    {t(
                      `adminSettings.configuration.fields.${alertEventField[event]}`,
                    )}
                  </th>
                  <td className="p-3">
                    {t(`Navbar.Notifications.filter_${rule.severity}`)}
                  </td>
                  <td className="p-3">{tr(rule.recipientMode)}</td>
                  <td className="p-3">
                    {rule.repeatMinutes === null
                      ? tr("disabled")
                      : tr("minutes", { count: rule.repeatMinutes })}
                  </td>
                  <td className="p-3">
                    <span
                      className={
                        rule.enabled && value.enabled
                          ? "text-status-success"
                          : "text-status-warning"
                      }
                    >
                      {tr(
                        !rule.enabled
                          ? "disabled"
                          : value.enabled
                            ? "enabled"
                            : "configuredPaused",
                      )}
                    </span>
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      className={formStyles.secondary}
                      onClick={() => setSelected(event)}
                    >
                      {tr("configure")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {active && (
        <section className="space-y-4 rounded-xl border border-primary/25 p-4">
          <header className="flex justify-between gap-3">
            <h3 className="font-semibold text-sm">
              {t(
                `adminSettings.configuration.fields.${alertEventField[active.event]}`,
              )}
            </h3>
            <button
              type="button"
              className={formStyles.secondary}
              onClick={() => setSelected(null)}
            >
              {t("common.close")}
            </button>
          </header>
          <fieldset disabled={disabled} className="space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={active.enabled}
                onChange={(event) => {
                  update({ ...active, enabled: event.target.checked });
                  const field = alertEventField[active.event];
                  if (
                    ["jobFailures", "backupFailures", "smtpFailures"].includes(
                      field,
                    )
                  )
                    onChange(field, event.target.checked);
                }}
                className="accent-primary"
              />
              {tr("enabled")}
            </label>
            <ConfigurationFields
              value={value as unknown as Record<string, unknown>}
              fields={[alertEventField[active.event]]}
              disabled={disabled}
              onChange={onChange}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span>{tr("severity")}</span>
                <select
                  className={formStyles.input}
                  value={active.severity}
                  onChange={(event) =>
                    update({
                      ...active,
                      severity: event.target
                        .value as AlertRulePolicy["severity"],
                    })
                  }
                >
                  {NOTIFICATION_SEVERITIES.map((severity) => (
                    <option key={severity} value={severity}>
                      {t(`Navbar.Notifications.filter_${severity}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span>{tr("recipientMode")}</span>
                <select
                  className={formStyles.input}
                  value={active.recipientMode}
                  onChange={(event) =>
                    update({
                      ...active,
                      recipientMode: event.target
                        .value as AlertRulePolicy["recipientMode"],
                    })
                  }
                >
                  {(["inherit", "extend", "replace"] as const).map((mode) => (
                    <option key={mode} value={mode}>
                      {tr(mode)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {active.recipientMode !== "inherit" && (
              <AlertRecipientEditor
                value={active.recipients}
                directory={directory}
                groups={management.groups}
                disabled={disabled}
                onChange={(recipients) => update({ ...active, recipients })}
              />
            )}
            <details className="space-y-3 rounded-xl border border-border-subtle p-3">
              <summary className="cursor-pointer text-xs">
                {tr("mandatory")}
              </summary>
              <p className="py-2 text-xs text-text-secondary">
                {tr("mandatoryHelp")}
              </p>
              <AlertRecipientEditor
                value={active.mandatoryRecipients}
                directory={directory}
                groups={management.groups}
                disabled={disabled}
                onChange={(mandatoryRecipients) =>
                  update({ ...active, mandatoryRecipients })
                }
              />
            </details>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span>{tr("repeatMinutes")}</span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  placeholder={tr("noReminders")}
                  className={formStyles.input}
                  value={active.repeatMinutes ?? ""}
                  onChange={(event) =>
                    update({
                      ...active,
                      repeatMinutes:
                        event.target.value === ""
                          ? null
                          : Number(event.target.value),
                    })
                  }
                />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={active.notifyRecovery}
                  onChange={(event) =>
                    update({ ...active, notifyRecovery: event.target.checked })
                  }
                />
                {tr("notifyRecovery")}
              </label>
            </div>
            <AlertChannelMatrix
              value={active.channels}
              disabled={disabled}
              onChange={(channels) => update({ ...active, channels })}
            />
            <button
              type="button"
              className={formStyles.secondary}
              onClick={() =>
                onManagementChange({
                  ...management,
                  rules: management.rules.filter(
                    (rule) => rule.event !== active.event,
                  ),
                })
              }
            >
              {tr("inheritDefaults")}
            </button>
          </fieldset>
        </section>
      )}
    </div>
  );
}
