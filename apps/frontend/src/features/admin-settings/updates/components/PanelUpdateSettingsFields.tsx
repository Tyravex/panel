import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  PanelUpdateSettings,
  PanelUpdateExecutorStatus,
} from "@shared/types";
import { InfoTip } from "@/shared/ui/InfoTip";
import { TimezoneSelect } from "@/shared/ui/TimezoneSelect";
import { SettingsStatusBadge } from "../../components/SettingsStatusBadge";

const control =
  "w-full rounded-xl border border-border-subtle bg-background p-3 text-sm disabled:opacity-50";
export const PanelUpdateSettingsFields = ({
  value,
  disabled,
  onChange,
  executorAvailable = false,
  executorReason,
  canDownload = true,
  canInstall = true,
}: {
  value: Record<string, unknown>;
  disabled: boolean;
  onChange: (field: string, value: unknown) => void;
  executorAvailable?: boolean;
  executorReason?: PanelUpdateExecutorStatus["reason"];
  canDownload?: boolean;
  canInstall?: boolean;
}) => {
  const { t } = useTranslation(),
    id = useId();
  const settings = value as unknown as PanelUpdateSettings;
  const ignoredExample =
    settings.channel === "testing"
      ? "1.0.1, 1.1.0-beta.1, 1.1.0-rc.1"
      : "1.0.1, 1.0.2";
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
  const toggle = (
    field: "automaticChecks" | "automaticDownload" | "automaticInstall",
    locked = false,
  ) => (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border-subtle p-4">
      <input
        id={`${id}-${field}`}
        type="checkbox"
        checked={settings[field]}
        disabled={locked || disabled}
        aria-describedby={locked ? `${id}-executor-help` : undefined}
        className="size-4 accent-primary"
        onChange={(event) => {
          if (field === "automaticInstall" && event.target.checked)
            onChange("automaticDownload", true);
          if (field === "automaticDownload" && !event.target.checked)
            onChange("automaticInstall", false);
          onChange(field, event.target.checked);
        }}
      />
      {label(field)}
      <SettingsStatusBadge
        tone={locked ? "warning" : settings[field] ? "positive" : "negative"}
      >
        {t(
          locked
            ? executorAvailable
              ? "panelUpdates.noPermission"
              : "panelUpdates.executorPending"
            : settings[field]
              ? "panelUpdates.enabled"
              : "panelUpdates.disabled",
        )}
      </SettingsStatusBadge>
    </div>
  );
  return (
    <fieldset disabled={disabled} className="space-y-5">
      {toggle("automaticChecks")}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          {label("channel")}
          <select
            id={`${id}-channel`}
            className={control}
            value={settings.channel}
            onChange={(event) => {
              onChange("channel", event.target.value);
              if (event.target.value === "stable") {
                if (settings.pinnedVersion?.includes("-"))
                  onChange("pinnedVersion", null);
                const ignored = settings.ignoredVersions.filter(
                  (version) => !version.includes("-"),
                );
                onChange("ignoredVersions", ignored);
                setIgnoredInput(ignored.join(", "));
              }
            }}
          >
            <option value="stable">{t("panelUpdates.channels.stable")}</option>
            <option value="testing">
              {t("panelUpdates.channels.testing")}
            </option>
          </select>
        </div>
        <div className="space-y-2">
          {label("checkIntervalHours")}
          <input
            id={`${id}-checkIntervalHours`}
            type="number"
            min={1}
            max={168}
            step={1}
            className={control}
            value={settings.checkIntervalHours}
            onChange={(event) =>
              onChange("checkIntervalHours", Number(event.target.value))
            }
          />
        </div>
      </div>
      {settings.channel === "testing" && (
        <p
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300"
        >
          {t("panelUpdates.testingWarning")}
        </p>
      )}
      <div className="space-y-3 rounded-xl border border-border-subtle p-4">
        <h3 className="font-semibold">{t("panelUpdates.automation")}</h3>
        <p id={`${id}-executor-help`} className="text-sm text-text-secondary">
          {executorReason
            ? t(`panelUpdates.executor.${executorReason}`)
            : t("panelUpdates.executorHelp")}
        </p>
        {toggle("automaticDownload", !executorAvailable || !canDownload)}
        {toggle("automaticInstall", !executorAvailable || !canInstall)}
      </div>
      <details className="rounded-xl border border-border-subtle p-4">
        <summary className="cursor-pointer font-semibold">
          {t("panelUpdates.advanced")}
        </summary>
        <div className="mt-5 space-y-5">
          <div className="space-y-2">
            {label("pinnedVersion")}
            <input
              id={`${id}-pinnedVersion`}
              type="text"
              maxLength={80}
              placeholder="1.0.0"
              className={control}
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
              placeholder={ignoredExample}
              aria-describedby={`${id}-ignored-help`}
              className={control}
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
            <div
              id={`${id}-ignored-help`}
              className="space-y-2 text-xs text-text-secondary"
            >
              <p>
                {t("panelUpdates.ignoredExamples")}:{" "}
                <code className="rounded bg-background px-2 py-1 text-text-primary">
                  {ignoredExample}
                </code>
              </p>
              <p>{t("panelUpdates.ignoredExamplesHelp")}</p>
            </div>
          </div>
          <p className="text-sm text-text-secondary">
            {t("panelUpdates.futurePolicy")}
          </p>
          <div className="space-y-2">
            {label("automaticScope")}
            <select
              id={`${id}-automaticScope`}
              className={control}
              value={settings.automaticScope}
              onChange={(event) =>
                onChange("automaticScope", event.target.value)
              }
            >
              <option value="patch">{t("panelUpdates.scopes.patch")}</option>
              <option value="minor">{t("panelUpdates.scopes.minor")}</option>
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["windowStart", "windowEnd"] as const).map((field) => (
              <div className="space-y-2" key={field}>
                {label(field)}
                <input
                  id={`${id}-${field}`}
                  type="time"
                  required
                  className={control}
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
          <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-3 text-sm font-medium">
              {t("panelUpdates.fields.updateDays")}
            </legend>
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <label key={day} className="flex items-center gap-2 text-sm">
                <input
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
        </div>
      </details>
    </fieldset>
  );
};
