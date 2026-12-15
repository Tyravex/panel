import { Radio, RefreshCw } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { UpdateSurface, updateControl } from "../UpdateSurface";
import { PolicyToggle } from "./PolicyToggle";
import { UpdatePolicySummary } from "./UpdatePolicySummary";
import type { UpdatePolicyProps } from "./types";
export function GeneralUpdatePolicy({
  settings,
  disabled,
  onChange,
  executorAvailable = false,
  executorReason,
  canDownload = true,
  canInstall = true,
}: UpdatePolicyProps) {
  const { t } = useTranslation(),
    id = useId();
  const lock = (permitted: boolean) =>
    !executorAvailable
      ? t(
          executorReason
            ? `panelUpdates.executor.${executorReason}`
            : "panelUpdates.executorPending",
        )
      : !permitted
        ? t("panelUpdates.noPermission")
        : undefined;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="space-y-5">
        <UpdateSurface title={t("panelUpdates.fields.channel")} icon={Radio}>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">
              {t("panelUpdates.fields.channel")}
            </legend>
            {(["stable", "testing"] as const).map((channel) => (
              <label
                key={channel}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${settings.channel === channel ? "border-primary/60 bg-primary/10" : "border-border-subtle bg-background/40"}`}
              >
                <input
                  className="mt-1 accent-primary"
                  name={id}
                  type="radio"
                  aria-label={t(`panelUpdates.channels.${channel}`)}
                  value={channel}
                  checked={settings.channel === channel}
                  disabled={disabled}
                  onChange={() => {
                    onChange("channel", channel);
                    if (channel === "stable") {
                      if (settings.pinnedVersion?.includes("-"))
                        onChange("pinnedVersion", null);
                      onChange(
                        "ignoredVersions",
                        settings.ignoredVersions.filter(
                          (version) => !version.includes("-"),
                        ),
                      );
                    }
                  }}
                />
                <span>
                  <span className="block text-sm font-semibold">
                    {t(`panelUpdates.channels.${channel}`)}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-text-secondary">
                    {t(`panelUpdates.workspace.channelHelp.${channel}`)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          {settings.channel === "testing" && (
            <p className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-6 text-amber-300">
              {t("panelUpdates.testingWarning")}
            </p>
          )}
        </UpdateSurface>
        <UpdateSurface title={t("panelUpdates.automation")} icon={RefreshCw}>
          {!executorAvailable && (
            <p className="text-xs leading-6 text-text-secondary">
              {t("panelUpdates.executorHelp")}
            </p>
          )}
          <PolicyToggle
            field="automaticChecks"
            checked={settings.automaticChecks}
            disabled={disabled}
            onChange={(value) => onChange("automaticChecks", value)}
          />
          <div className="space-y-2">
            <div className="flex gap-2 text-sm">
              <label htmlFor={`${id}-interval`}>
                {t("panelUpdates.fields.checkIntervalHours")}
              </label>
              <InfoTip label={t("panelUpdates.fields.checkIntervalHours")}>
                {t("panelUpdates.help.checkIntervalHours")}
              </InfoTip>
            </div>
            <input
              id={`${id}-interval`}
              className={updateControl}
              type="number"
              min={1}
              max={168}
              step={1}
              value={settings.checkIntervalHours}
              onChange={(event) =>
                onChange("checkIntervalHours", Number(event.target.value))
              }
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <PolicyToggle
              field="automaticDownload"
              checked={settings.automaticDownload}
              disabled={disabled || !!lock(canDownload)}
              unavailable={lock(canDownload)}
              onChange={(value) => {
                if (!value) onChange("automaticInstall", false);
                onChange("automaticDownload", value);
              }}
            />
            <PolicyToggle
              field="automaticInstall"
              checked={settings.automaticInstall}
              disabled={disabled || !!lock(canInstall)}
              unavailable={lock(canInstall)}
              onChange={(value) => {
                if (value) onChange("automaticDownload", true);
                onChange("automaticInstall", value);
              }}
            />
          </div>
          <p className="text-xs leading-6 text-text-secondary">
            {t("panelUpdates.futurePolicy")}
          </p>
        </UpdateSurface>
      </div>
      <UpdatePolicySummary settings={settings} />
    </div>
  );
}
