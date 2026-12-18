import { useTranslation } from "react-i18next";
import {
  NOTIFICATION_CATEGORIES,
  SYSTEM_ALERT_EVENTS,
  type AlertManagementConfiguration,
} from "@shared/types";
import { formStyles } from "@/shared/ui/form/styles";
import { alertEventField } from "../lib/alertRuleDefaults";
const local = (iso: string) => {
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? new Date(date.getTime() - date.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
    : "";
};
export function AlertSilences({
  value,
  onChange,
  disabled,
}: {
  value: AlertManagementConfiguration;
  onChange: (value: AlertManagementConfiguration) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.alertManagement.${key}`, values);
  const update = (
    id: string,
    patch: Partial<AlertManagementConfiguration["silences"][number]>,
  ) =>
    onChange({
      ...value,
      silences: value.silences.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    });
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <h3 className="font-semibold text-sm">{tr("silences")}</h3>
      <p className="text-xs text-text-secondary">{tr("silenceHelp")}</p>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={value.silenceExpectedMaintenance}
          className="accent-primary"
          onChange={(event) =>
            onChange({
              ...value,
              silenceExpectedMaintenance: event.target.checked,
            })
          }
        />
        {tr("silenceMaintenance")}
      </label>
      {value.silences.map((item) => (
        <section
          className="space-y-3 rounded-xl border border-border-subtle p-3"
          key={item.id}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span>{tr("category")}</span>
              <select
                className={formStyles.input}
                value={item.category ?? ""}
                onChange={(event) =>
                  update(item.id, {
                    category: (event.target.value ||
                      null) as typeof item.category,
                  })
                }
              >
                <option value="">{tr("all")}</option>
                {NOTIFICATION_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t(
                      `userSettings.notificationPreferences.categories.${category}`,
                    )}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span>{tr("rule")}</span>
              <select
                className={formStyles.input}
                value={item.event ?? ""}
                onChange={(event) =>
                  update(item.id, {
                    event: (event.target.value || null) as typeof item.event,
                  })
                }
              >
                <option value="">{tr("all")}</option>
                {SYSTEM_ALERT_EVENTS.map((event) => (
                  <option key={event} value={event}>
                    {t(
                      `adminSettings.configuration.fields.${alertEventField[event]}`,
                    )}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span>{tr("resourceIdOptional")}</span>
              <input
                maxLength={100}
                className={formStyles.input}
                value={item.resourceId ?? ""}
                onChange={(event) =>
                  update(item.id, { resourceId: event.target.value || null })
                }
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>{tr("reason")}</span>
              <input
                maxLength={500}
                required
                className={formStyles.input}
                value={item.reason}
                onChange={(event) =>
                  update(item.id, { reason: event.target.value })
                }
              />
            </label>
            {(["startsAt", "endsAt"] as const).map((field) => (
              <label key={field} className="space-y-1 text-xs">
                <span>{tr(field)}</span>
                <input
                  type="datetime-local"
                  className={formStyles.input}
                  required
                  value={local(item[field])}
                  onChange={(event) => {
                    const parsed = new Date(event.target.value);
                    if (Number.isFinite(parsed.getTime()))
                      update(item.id, { [field]: parsed.toISOString() });
                  }}
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            className={formStyles.secondary}
            onClick={() =>
              onChange({
                ...value,
                silences: value.silences.filter((row) => row.id !== item.id),
              })
            }
          >
            {tr("endSilence")}
          </button>
        </section>
      ))}
      <button
        type="button"
        disabled={disabled || value.silences.length >= 100}
        className={formStyles.secondary}
        onClick={() =>
          onChange({
            ...value,
            silences: [
              ...value.silences,
              {
                id: crypto.randomUUID(),
                category: null,
                event: null,
                resourceId: null,
                reason: tr("scheduledMaintenance"),
                startsAt: new Date().toISOString(),
                endsAt: new Date(Date.now() + 3600000).toISOString(),
              },
            ],
          })
        }
      >
        {tr("addSilence")}
      </button>
    </fieldset>
  );
}
