import { ClipboardCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PanelUpdateSettings } from "@shared/types";
import { UpdateFact, UpdateSurface } from "../UpdateSurface";
export function UpdatePolicySummary({
  settings,
}: {
  settings: PanelUpdateSettings;
}) {
  const { t } = useTranslation();
  return (
    <UpdateSurface
      title={t("panelUpdates.workspace.policySummary")}
      icon={ClipboardCheck}
    >
      <p className="text-xs text-text-secondary">
        {t("panelUpdates.workspace.draftSummary")}
      </p>
      <dl className="text-sm">
        <UpdateFact label={t("panelUpdates.fields.channel")}>
          {t(`panelUpdates.channels.${settings.channel}`)}
        </UpdateFact>
        {(
          ["automaticChecks", "automaticDownload", "automaticInstall"] as const
        ).map((field) => (
          <UpdateFact key={field} label={t(`panelUpdates.fields.${field}`)}>
            <span
              className={settings[field] ? "text-emerald-400" : "text-rose-400"}
            >
              {t(
                settings[field]
                  ? "panelUpdates.enabled"
                  : "panelUpdates.disabled",
              )}
            </span>
          </UpdateFact>
        ))}
        <UpdateFact label={t("panelUpdates.workspace.window")}>
          {settings.windowStart}–{settings.windowEnd}
        </UpdateFact>
        <UpdateFact label={t("panelUpdates.fields.timeZone")}>
          {settings.timeZone}
        </UpdateFact>
        <UpdateFact label={t("panelUpdates.fields.updateDays")}>
          {settings.updateDays.length}/7
        </UpdateFact>
        <UpdateFact label={t("panelUpdates.fields.pinnedVersion")}>
          {settings.pinnedVersion || "—"}
        </UpdateFact>
        <UpdateFact label={t("panelUpdates.fields.ignoredVersions")}>
          {settings.ignoredVersions.length}
        </UpdateFact>
      </dl>
    </UpdateSurface>
  );
}
