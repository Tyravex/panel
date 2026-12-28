import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { ConfigurationSummary } from "@/features/admin-settings/system/components/ConfigurationSummary";
import { systemOperationsPath } from "@/features/admin-settings/config/settingsNavigation";
export function AdminBackupSettingsPage() {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion),
    permissions = user?.permissions ?? [];
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="backups">
      <div className="space-y-4">
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {permissions.includes("backup:read") && (
            <ConfigurationSummary
              section="backups"
              permissions={permissions}
              sessionKey={`${user?.id}:${session}`}
            />
          )}
          {permissions.includes("system:read") && (
            <ConfigurationSummary
              section="operations"
              permissions={permissions}
              sessionKey={`${user?.id}:${session}`}
            />
          )}
        </div>
        <Link
          to={`${systemOperationsPath}${permissions.includes("backup:read") ? "?view=backups" : ""}`}
          className="inline-flex rounded-lg border border-border-subtle px-3 py-2 text-sm text-primary"
        >
          {t(
            permissions.includes("backup:read")
              ? "adminSettings.workspace.backupHistory"
              : "adminSettings.workspace.operations.title",
          )}
        </Link>
        <p className="text-xs text-text-secondary">
          {t("adminSettings.workspace.auditRetentionHelp")}
        </p>
      </div>
    </AdminSettingsLayout>
  );
}
