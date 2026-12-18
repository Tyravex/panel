import { Link } from "react-router-dom";
import { Bell, Eye, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AlertMonitoringRules } from "./management/components/AlertMonitoringRules";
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
          {value && (
            <dl className="grid gap-3 rounded-xl border border-border-subtle bg-background/30 p-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-text-secondary">
                  {t("adminSettings.configuration.fields.recipientPermissions")}
                </dt>
                <dd className="mt-1">
                  {(value.recipientPermissions ?? ["system:read"])
                    .map((permission) =>
                      t(
                        `adminSettings.alertRules.recipients.${permission.split(":")[0]}`,
                      ),
                    )
                    .join(", ")}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">
                  {t(
                    "adminSettings.configuration.fields.repeatIntervalMinutes",
                  )}
                </dt>
                <dd className="mt-1">
                  {t("adminSettings.workspace.afterMinutes", {
                    count: value.repeatIntervalMinutes ?? 60,
                  })}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-secondary">
                  {t("adminSettings.configuration.fields.notifyRecovery")}
                </dt>
                <dd className="mt-1">
                  {t(
                    (value.notifyRecovery ?? true)
                      ? "adminSettings.overview.enabled"
                      : "adminSettings.overview.disabled",
                  )}
                </dd>
              </div>
            </dl>
          )}
          {value && <AlertMonitoringRules settings={value} />}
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
