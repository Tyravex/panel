import { Link } from "react-router-dom";
import {
  Activity,
  Archive,
  Clock,
  Mail,
  SlidersHorizontal,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { ConfigurationSummary } from "./ConfigurationSummary";
import { SettingsSummaryCard } from "../../components/SettingsSummaryCard";
import { diagnosticsSettingsPath } from "../../config/settingsNavigation";
export function SystemOverview({
  permissions,
  sessionKey,
}: {
  permissions: readonly string[];
  sessionKey: string;
}) {
  const { t } = useTranslation();
  const entries = [
    {
      id: "diagnostics",
      path: diagnosticsSettingsPath,
      permission: "system:read",
      Icon: Activity,
    },
    {
      id: "mail",
      path: "/admin/settings/system/mail",
      permission: "mail:read",
      Icon: Mail,
    },
    {
      id: "backups",
      path: "/admin/settings/system/backups",
      permission: "backup:read",
      Icon: Archive,
    },
    {
      id: "operations",
      path: "/admin/settings/system/operations",
      permission: "system:read",
      Icon: Clock,
    },
    {
      id: "resources",
      path: "/admin/settings/system/resources",
      permission: "system:read",
      Icon: SlidersHorizontal,
    },
  ] as const;
  return (
    <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {entries
        .filter((entry) => permissions.includes(entry.permission))
        .map(({ id, path, Icon }) =>
          id === "diagnostics" ? (
            <SettingsSummaryCard
              key={id}
              title={t(`adminSettings.operations.${id}`)}
              description={t(`adminSettings.operations.${id}Help`)}
              icon={Icon}
              actions={
                <Link
                  to={path}
                  className="rounded-xl border border-border-subtle px-4 py-2.5 text-sm font-semibold text-primary"
                >
                  {t("adminSettings.overview.open")} →
                </Link>
              }
            >
              <p className="text-text-secondary">
                {t(`adminSettings.overview.${id}Hint`)}
              </p>
            </SettingsSummaryCard>
          ) : (
            <ConfigurationSummary
              key={id}
              section={id}
              sessionKey={sessionKey}
              permissions={permissions}
              operationsLink={id === "mail" || id === "backups"}
            />
          ),
        )}
      {permissions.includes("settings:read") && (
        <SettingsSummaryCard
          title={t("panelUpdates.title")}
          description={t("panelUpdates.description")}
          icon={Activity}
          actions={
            <Link
              className="text-sm text-primary"
              to="/admin/settings/system/updates"
            >
              {t("adminSettings.overview.open")}
            </Link>
          }
        >
          <p className="text-sm text-text-secondary">
            {t("panelUpdates.description")}
          </p>
        </SettingsSummaryCard>
      )}
    </section>
  );
}
