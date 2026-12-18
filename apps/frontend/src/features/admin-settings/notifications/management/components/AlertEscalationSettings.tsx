import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  emptyAlertRecipients,
  type AlertManagementConfiguration,
  type AlertRecipientDirectory,
  type AlertSettings,
  type SystemAlertEvent,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { AlertRecipientEditor } from "./AlertRecipientEditor";
import { alertEventField, alertRuleDefaults } from "../lib/alertRuleDefaults";
const events = [
  "nodeOffline",
  "diskLow",
  "certificateExpiring",
  "backupStorageLow",
] as const;
export function AlertEscalationSettings({
  value,
  management,
  directory,
  disabled,
  onChange,
}: {
  value: AlertSettings;
  management: AlertManagementConfiguration;
  directory: AlertRecipientDirectory | undefined;
  disabled: boolean;
  onChange: (value: AlertManagementConfiguration) => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const [event, setEvent] = useState<SystemAlertEvent>("nodeOffline");
  const rule =
    management.rules.find((item) => item.event === event) ??
    alertRuleDefaults(event, value);
  const update = (escalation: typeof rule.escalation) =>
    onChange({
      ...management,
      rules: [
        ...management.rules.filter((item) => item.event !== event),
        { ...rule, escalation },
      ],
    });
  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-sm">{tr("escalation")}</h3>
      <p className="text-xs leading-5 text-text-secondary">
        {tr("escalationHelp")}
      </p>
      <select
        aria-label={tr("rule")}
        className={formStyles.input}
        value={event}
        onChange={(input) => setEvent(input.target.value as SystemAlertEvent)}
      >
        {events.map((id) => (
          <option key={id} value={id}>
            {t(`adminSettings.configuration.fields.${alertEventField[id]}`)}
          </option>
        ))}
      </select>
      <fieldset disabled={disabled} className="space-y-3">
        {rule.escalation.map((step, index) => (
          <details
            key={step.id}
            className="rounded-xl border border-border-subtle p-3"
          >
            <summary className="cursor-pointer text-xs">
              {tr("step", { count: index + 1 })} ·{" "}
              {tr("minutes", { count: step.afterMinutes })} ·{" "}
              {t(`Navbar.Notifications.filter_${step.severity}`)}
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span>{tr("afterMinutes")}</span>
                  <input
                    type="number"
                    min={1}
                    max={10080}
                    className={formStyles.input}
                    value={step.afterMinutes}
                    onChange={(input) =>
                      update(
                        rule.escalation.map((item) =>
                          item.id === step.id
                            ? {
                                ...item,
                                afterMinutes: Number(input.target.value),
                              }
                            : item,
                        ),
                      )
                    }
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>{tr("severity")}</span>
                  <select
                    className={formStyles.input}
                    value={step.severity}
                    onChange={(input) =>
                      update(
                        rule.escalation.map((item) =>
                          item.id === step.id
                            ? {
                                ...item,
                                severity: input.target
                                  .value as typeof item.severity,
                              }
                            : item,
                        ),
                      )
                    }
                  >
                    {["warning", "error", "critical"].map((level) => (
                      <option key={level} value={level}>
                        {t(`Navbar.Notifications.filter_${level}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={step.onlyUnacknowledged}
                  className="accent-primary"
                  onChange={(input) =>
                    update(
                      rule.escalation.map((item) =>
                        item.id === step.id
                          ? {
                              ...item,
                              onlyUnacknowledged: input.target.checked,
                            }
                          : item,
                      ),
                    )
                  }
                />
                {tr("onlyUnacknowledged")}
              </label>
              <AlertRecipientEditor
                disabled={disabled}
                directory={directory}
                groups={management.groups}
                value={step.recipients}
                onChange={(recipients) =>
                  update(
                    rule.escalation.map((item) =>
                      item.id === step.id ? { ...item, recipients } : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className={formStyles.secondary}
                onClick={() =>
                  update(rule.escalation.filter((item) => item.id !== step.id))
                }
              >
                {t("common.delete")}
              </button>
            </div>
          </details>
        ))}
        <button
          type="button"
          disabled={disabled || rule.escalation.length >= 5}
          className={formStyles.secondary}
          onClick={() =>
            update([
              ...rule.escalation,
              {
                id: crypto.randomUUID(),
                afterMinutes: 15,
                onlyUnacknowledged: true,
                severity: "critical",
                recipients: emptyAlertRecipients(),
              },
            ])
          }
        >
          {tr("addStep")}
        </button>
      </fieldset>
    </section>
  );
}
