import { Link } from "react-router-dom";
import { Bell, Eye, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AlertSettings } from "@shared/types";
import { useConfiguration } from "../system/hooks/useConfiguration";
import { configurationEditPath } from "../system/config/configurationViews";
import { ConfigurationActivation } from "../system/components/ConfigurationActivation";
import { SettingsStatusBadge } from "../components/SettingsStatusBadge";
import { settingsStyles } from "../components/settingsStyles";
import { formStyles } from "@/shared/ui/form/styles";
import { AlertTestAction } from "./AlertTestAction";

export function AlertRulesOverview({
  permissions,
  sessionKey,
}: {
  permissions: readonly string[];
  sessionKey: string;
}) {
  const { t } = useTranslation(),
    query = useConfiguration("alerts", sessionKey);
  const canManage = permissions.includes("system:manage");
  const record = query.data,
    value = record?.value;
  const rows: {
    field: keyof AlertSettings;
    enabled: boolean;
    condition: string;
  }[] = value
    ? [
        {
          field: "offlineMinutes",
          enabled: true,
          condition: t("adminSettings.workspace.afterMinutes", {
            count: value.offlineMinutes,
          }),
        },
        ...(["jobFailures", "backupFailures", "smtpFailures"] as const).map(
          (field) => ({
            field,
            enabled: value[field],
            condition: t("adminSettings.workspace.onFailure"),
          }),
        ),
        {
          field: "minFreeDiskPercent",
          enabled: true,
          condition: t("adminSettings.workspace.belowPercent", {
            value: value.minFreeDiskPercent,
          }),
        },
        {
          field: "certificateWarningDays",
          enabled: true,
          condition: t("adminSettings.workspace.withinDays", {
            count: value.certificateWarningDays,
          }),
        },
        {
          field: "backupStorageWarningPercent",
          enabled: true,
          condition: t("adminSettings.workspace.abovePercent", {
            value: value.backupStorageWarningPercent,
          }),
        },
      ]
    : [];
  return (
    <section
      className={`space-y-4 ${settingsStyles.card}`}
      aria-label={t("adminSettings.configuration.sections.alerts")}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <div className={settingsStyles.icon}>
            <Bell size={20} aria-hidden="true" />
          </div>
          <div>
            <h2 className={settingsStyles.title}>
              {t("adminSettings.configuration.sections.alerts")}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              {t("adminSettings.configuration.descriptions.alerts")}
            </p>
          </div>
        </div>
        {value && (
          <SettingsStatusBadge tone={value.enabled ? "positive" : "negative"}>
            {t(
              value.enabled
                ? "adminSettings.overview.enabled"
                : "adminSettings.overview.disabled",
            )}
          </SettingsStatusBadge>
        )}
      </header>
      {query.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : query.isError ? (
        <div role="alert" className="space-y-2 text-sm text-status-danger">
          <p>{t("adminSettings.configuration.error")}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className={formStyles.secondary}
          >
            {t("common.refresh")}
          </button>
        </div>
      ) : (
        <>
          {!value?.enabled && (
            <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300">
              {t("adminSettings.workspace.alertsPaused")}
            </p>
          )}
          <div className="overflow-x-auto rounded-xl border border-border-subtle">
            <table className="w-full text-left text-sm">
              <thead className="bg-background/50 text-xs text-text-secondary">
                <tr>
                  <th scope="col" className="p-3">
                    {t("adminSettings.workspace.rule")}
                  </th>
                  <th scope="col" className="p-3">
                    {t("adminSettings.workspace.condition")}
                  </th>
                  <th scope="col" className="p-3">
                    {t("adminSettings.workspace.currentState")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rows.map((row) => (
                  <tr key={row.field}>
                    <th scope="row" className="p-3 font-medium">
                      {t(`adminSettings.configuration.fields.${row.field}`)}
                    </th>
                    <td className="p-3 text-text-secondary">{row.condition}</td>
                    <td className="p-3">
                      <SettingsStatusBadge
                        tone={
                          !row.enabled
                            ? "negative"
                            : value?.enabled
                              ? "positive"
                              : "warning"
                        }
                      >
                        {t(
                          !row.enabled
                            ? "adminSettings.overview.disabled"
                            : value?.enabled
                              ? "adminSettings.overview.enabled"
                              : "adminSettings.workspace.configuredPaused",
                        )}
                      </SettingsStatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {record && (
            <footer className="flex flex-wrap items-start gap-2 border-t border-border-subtle pt-3">
              <Link
                to={configurationEditPath("alerts")}
                className={formStyles.secondary}
              >
                {canManage ? (
                  <Pencil size={15} aria-hidden="true" />
                ) : (
                  <Eye size={15} aria-hidden="true" />
                )}
                {t(
                  canManage
                    ? "adminSettings.overview.edit"
                    : "adminSettings.overview.details",
                )}
              </Link>
              {canManage && (
                <>
                  <ConfigurationActivation
                    record={record}
                    sessionKey={sessionKey}
                  />
                  <AlertTestAction key={sessionKey} />
                </>
              )}
            </footer>
          )}
        </>
      )}
    </section>
  );
}
