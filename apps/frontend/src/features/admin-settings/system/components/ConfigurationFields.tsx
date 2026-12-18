import { useTranslation } from "react-i18next";
import { useId } from "react";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import {
  ALERT_RECIPIENT_PERMISSIONS,
  type ResourcePreset,
} from "@shared/types";
import { ResourcePresetsEditor } from "./ResourcePresetsEditor";
import { SettingsStatusBadge } from "../../components/SettingsStatusBadge";
import { formStyles } from "@/shared/ui/form/styles";
export function ConfigurationFields({
  value,
  disabled,
  onChange,
  fields,
}: {
  value: Record<string, unknown>;
  disabled: boolean;
  onChange: (field: string, value: unknown) => void;
  fields?: readonly string[];
}) {
  const { t } = useTranslation();
  const id = useId();
  const nullable = [
    "maxIdleMinutes",
    "maxConcurrentSessions",
    "storageLimitMb",
  ];
  const control = formStyles.input;
  const localDateTime = (raw: unknown) => {
    if (typeof raw !== "string") return "";
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  if (Array.isArray(value.presets))
    return (
      <ResourcePresetsEditor
        value={value.presets as ResourcePreset[]}
        disabled={disabled}
        onChange={(presets) => onChange("presets", presets)}
      />
    );
  return (
    <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
      {Object.entries(value)
        .filter(
          ([field]) =>
            !["mfaRequiredSince", "management"].includes(field) &&
            (!fields || fields.includes(field)),
        )
        .map(([field, current]) => (
          <div
            key={field}
            data-setting-field={field}
            className={`${typeof current === "boolean" ? "flex min-h-11 flex-wrap items-center gap-2 rounded-xl border border-border-subtle p-3" : "block space-y-2"} ${field.startsWith("message") ? "sm:col-span-2" : ""}`}
          >
            {typeof current === "boolean" && (
              <input
                id={`${id}-${field}`}
                type="checkbox"
                className="size-4 accent-primary"
                checked={current}
                onChange={(event) => onChange(field, event.target.checked)}
              />
            )}
            <span className="flex items-center gap-2 text-sm font-medium">
              <label htmlFor={`${id}-${field}`}>
                {t(`adminSettings.configuration.fields.${field}`)}
              </label>
              <InfoTip
                label={t("adminSettings.configuration.fieldInfo", {
                  field: t(`adminSettings.configuration.fields.${field}`),
                })}
              >
                {t(`adminSettings.configuration.help.${field}`)}
              </InfoTip>
            </span>
            {typeof current === "boolean" && (
              <SettingsStatusBadge tone={current ? "positive" : "negative"}>
                {t(
                  current
                    ? "adminSettings.overview.enabled"
                    : "adminSettings.overview.disabled",
                )}
              </SettingsStatusBadge>
            )}
            {field === "recipientPermissions" && Array.isArray(current) ? (
              <div className="space-y-2 rounded-xl border border-border-subtle p-3">
                {ALERT_RECIPIENT_PERMISSIONS.map((permission) => (
                  <label
                    key={permission}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={current.includes(permission)}
                      onChange={(event) =>
                        onChange(
                          field,
                          event.target.checked
                            ? [...current, permission]
                            : current.filter((value) => value !== permission),
                        )
                      }
                    />
                    <span>
                      {t(
                        `adminSettings.alertRules.recipients.${permission.split(":")[0]}`,
                      )}
                    </span>
                  </label>
                ))}
              </div>
            ) : field === "mode" ? (
              <select
                id={`${id}-${field}`}
                className={control}
                value={String(current)}
                onChange={(event) => onChange(field, event.target.value)}
              >
                {["off", "banner", "read-only", "restricted"].map((mode) => (
                  <option key={mode} value={mode}>
                    {t(`adminSettings.configuration.modes.${mode}`)}
                  </option>
                ))}
              </select>
            ) : field === "startsAt" || field === "endsAt" ? (
              <input
                id={`${id}-${field}`}
                className={control}
                type="datetime-local"
                value={localDateTime(current)}
                onChange={(event) =>
                  onChange(
                    field,
                    event.target.value
                      ? new Date(event.target.value).toISOString()
                      : null,
                  )
                }
              />
            ) : field.startsWith("message") ? (
              <textarea
                id={`${id}-${field}`}
                className={control}
                rows={3}
                maxLength={1000}
                value={String(current)}
                onChange={(event) => onChange(field, event.target.value)}
              />
            ) : typeof current === "number" || nullable.includes(field) ? (
              <input
                id={`${id}-${field}`}
                className={control}
                type="number"
                step={1}
                value={current === null ? "" : String(current)}
                onChange={(event) =>
                  onChange(
                    field,
                    event.target.value === "" && nullable.includes(field)
                      ? null
                      : Number(event.target.value),
                  )
                }
              />
            ) : typeof current !== "boolean" ? (
              <input
                id={`${id}-${field}`}
                className={control}
                type={field === "from" ? "email" : "text"}
                maxLength={254}
                value={String(current ?? "")}
                onChange={(event) => onChange(field, event.target.value)}
              />
            ) : null}
          </div>
        ))}
    </fieldset>
  );
}
