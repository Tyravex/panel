import type { ConfigurationSection } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { ConfigurationSummary } from "@/features/admin-settings/system/components/ConfigurationSummary";
import { configurationTab } from "@/features/admin-settings/system/config/configurationViews";
import { ConfigurationEditor } from "@/features/admin-settings/system/components/ConfigurationEditor";
import { AlertManagementFields } from "@/features/admin-settings/notifications/management/AlertManagementFields";
import { ResetEntry } from "@/features/admin-settings/reset/ResetEntry";

export function AdminConfigurationPage({
  section,
}: {
  section: ConfigurationSection;
}) {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const activeTab = configurationTab(section);
  return (
    <AdminSettingsLayout permissions={permissions} activeTab={activeTab}>
      <div className="space-y-6">
        {section === "alerts" ? (
          <ConfigurationEditor
            section="alerts"
            renderFields={AlertManagementFields}
            permissions={permissions}
            sessionKey={`${user?.id}:${session}`}
          />
        ) : (
          <ConfigurationSummary
            section={section}
            permissions={user?.permissions ?? []}
            sessionKey={`${user?.id}:${session}`}
          />
        )}
        {section === "maintenance" &&
          user?.roles.includes("Owner") &&
          permissions.includes("system:manage") && (
            <div className="border-t border-status-danger/30 pt-6">
              <ResetEntry />
            </div>
          )}
      </div>
    </AdminSettingsLayout>
  );
}
