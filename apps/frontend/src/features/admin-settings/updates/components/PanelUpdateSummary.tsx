import { Download } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SettingsSummaryCard } from "../../components/SettingsSummaryCard";
import { SettingsStatusBadge } from "../../components/SettingsStatusBadge";
import { useConfiguration } from "../../system/hooks/useConfiguration";

export function PanelUpdateSummary({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation(),
    query = useConfiguration("updates", sessionKey);
  const settings = query.data?.value;
  return (
    <SettingsSummaryCard
      icon={Download}
      title={t("panelUpdates.title")}
      description={t("panelUpdates.description")}
      actions={
        <div className="flex flex-wrap gap-3">
          <Link
            to="/admin/settings/system/updates"
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-primary"
          >
            {t("adminSettings.overview.open")}
          </Link>
          <Link
            to="/admin/settings/system/updates?tab=settings"
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-primary"
          >
            {t("panelUpdates.tabs.settings")}
          </Link>
        </div>
      }
    >
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.error")}
        </p>
      )}
      {settings && (
        <div className="space-y-3 text-sm">
          <p>
            {t("panelUpdates.fields.channel")}:{" "}
            {t(`panelUpdates.channels.${settings.channel}`)}
          </p>
          <SettingsStatusBadge
            tone={settings.automaticChecks ? "positive" : "negative"}
          >
            {t(
              settings.automaticChecks
                ? "panelUpdates.checksEnabled"
                : "panelUpdates.checksDisabled",
            )}
          </SettingsStatusBadge>
        </div>
      )}
    </SettingsSummaryCard>
  );
}
