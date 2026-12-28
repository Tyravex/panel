import { useEffect, useId, useState } from "react";
import { CalendarClock, ListFilter, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { TimezoneSelect } from "@/shared/ui/timezone-select/TimezoneSelect";
import { UpdateSurface, updateButton, updateControl } from "../UpdateSurface";
import { UpdateSchedulePreview } from "./UpdateSchedulePreview";
import type { UpdatePolicyProps } from "./types";

export function AdvancedUpdatePolicy({
  settings,
  disabled,
  onChange,
}: UpdatePolicyProps) {
  const { t } = useTranslation(),
    id = useId();
  const permissions = useAuthStore((state) => state.user?.permissions);
  const [ignoredInput, setIgnoredInput] = useState(
    settings.ignoredVersions.join(", "),
  );
  useEffect(() => {
    const parsed = ignoredInput
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (JSON.stringify(parsed) !== JSON.stringify(settings.ignoredVersions))
      setIgnoredInput(settings.ignoredVersions.join(", "));
  }, [ignoredInput, settings.ignoredVersions]);
  const example =
    settings.channel === "testing"
      ? "1.0.1, 1.1.0-beta.1, 1.1.0-rc.1"
      : "1.0.1, 1.0.2";
  const label = (field: string) => (
    <span className="flex items-center gap-2 text-sm font-medium">
      <label htmlFor={`${id}-${field}`}>
        {t(`panelUpdates.fields.${field}`)}
      </label>
      <InfoTip label={t(`panelUpdates.fields.${field}`)}>
        {t(`panelUpdates.help.${field}`)}
      </InfoTip>
    </span>
  );
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <UpdateSurface
          title={t("panelUpdates.workspace.schedule")}
          icon={CalendarClock}
        >
          <div className="space-y-2">
            {label("automaticScope")}
            <select
              id={`${id}-automaticScope`}
              className={updateControl}
              value={settings.automaticScope}
              onChange={(event) =>
                onChange("automaticScope", event.target.value)
              }
            >
              {(["patch", "minor"] as const).map((scope) => (
                <option key={scope} value={scope}>
                  {t(`panelUpdates.scopes.${scope}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["windowStart", "windowEnd"] as const).map((field) => (
              <div key={field} className="space-y-2">
                {label(field)}
                <input
                  id={`${id}-${field}`}
                  type="time"
                  required
                  className={updateControl}
                  value={settings[field]}
                  onChange={(event) => onChange(field, event.target.value)}
                />
              </div>
            ))}
          </div>
          <TimezoneSelect
            value={settings.timeZone}
            onChange={(zone) => onChange("timeZone", zone)}
          />
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-3 text-sm font-medium">
              {t("panelUpdates.fields.updateDays")}
            </legend>
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <label
                key={day}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${settings.updateDays.includes(day) ? "border-primary/40 bg-primary/10 text-primary" : "border-border-subtle text-text-secondary"}`}
              >
                <input
                  className="accent-primary"
                  type="checkbox"
                  checked={settings.updateDays.includes(day)}
                  onChange={(event) =>
                    onChange(
                      "updateDays",
                      event.target.checked
                        ? [...settings.updateDays, day].sort()
                        : settings.updateDays.filter((item) => item !== day),
                    )
                  }
                />
                {t(`panelUpdates.days.${day}`)}
              </label>
            ))}
          </fieldset>
          <p className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-6 text-amber-300">
            {t("panelUpdates.futurePolicy")}
          </p>
        </UpdateSurface>
        <UpdateSchedulePreview settings={settings} />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <UpdateSurface
          title={t("panelUpdates.workspace.versionRules")}
          icon={ListFilter}
        >
          <div className="space-y-2">
            {label("pinnedVersion")}
            <input
              id={`${id}-pinnedVersion`}
              type="text"
              maxLength={80}
              placeholder="1.0.0"
              className={updateControl}
              value={settings.pinnedVersion ?? ""}
              onChange={(event) =>
                onChange("pinnedVersion", event.target.value.trim() || null)
              }
            />
          </div>
          <div className="space-y-2">
            {label("ignoredVersions")}
            <input
              id={`${id}-ignoredVersions`}
              type="text"
              maxLength={4050}
              placeholder={example}
              aria-describedby={`${id}-examples`}
              className={updateControl}
              value={ignoredInput}
              onChange={(event) => {
                setIgnoredInput(event.target.value);
                onChange(
                  "ignoredVersions",
                  event.target.value
                    .split(",")
                    .map((part) => part.trim())
                    .filter(Boolean),
                );
              }}
            />
            <p
              id={`${id}-examples`}
              className="text-xs leading-6 text-text-secondary"
            >
              {t("panelUpdates.ignoredExamples")}:{" "}
              <code className="break-words text-primary">{example}</code>
              <br />
              {t("panelUpdates.ignoredExamplesHelp")}
            </p>
          </div>
        </UpdateSurface>
        <UpdateSurface
          title={t("panelUpdates.workspace.safety")}
          icon={ShieldCheck}
        >
          <p className="text-sm leading-6 text-text-secondary">
            {t("panelUpdates.workspace.safeguardsHelp")}
          </p>
          <ul className="space-y-3 text-sm">
            {["signature", "lock", "backup", "health", "rollback"].map(
              (item) => (
                <li key={item} className="flex items-start gap-2">
                  <ShieldCheck
                    size={16}
                    className="mt-0.5 shrink-0 text-emerald-400"
                  />
                  {t(`panelUpdates.workspace.safeguards.${item}`)}
                </li>
              ),
            )}
          </ul>
          {!disabled && (
            <div className="flex flex-wrap gap-2">
              {permissions?.includes("backup:read") && (
                <Link
                  className={updateButton}
                  to="/admin/settings/system/backups"
                >
                  {t("panelUpdates.workspace.backupSettings")}
                </Link>
              )}
              {permissions?.includes("settings:read") && (
                <Link className={updateButton} to="/admin/settings/alerts">
                  {t("panelUpdates.workspace.alertSettings")}
                </Link>
              )}
            </div>
          )}
        </UpdateSurface>
      </div>
    </div>
  );
}
