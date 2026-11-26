import type { ConfigurationSection } from "@shared/types";
import { useAuthStore } from "@/app/store/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { ConfigurationSummary } from "@/features/admin-settings/system/components/ConfigurationSummary";
import {
  configurationTab,
  securityViews,
} from "@/features/admin-settings/system/config/configurationViews";
import { SystemOperationsPanel } from "@/features/admin-settings/system/components/SystemOperationsPanel";

export function AdminConfigurationPage({
  section,
}: {
  section: ConfigurationSection;
}) {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const activeTab = configurationTab(section);
  return (
    <AdminSettingsLayout activeTab={activeTab}>
      <div className="space-y-6">
        {section === "security" ? (
          <div className="grid items-start gap-5 xl:grid-cols-2">
            {securityViews.map((view) => (
              <ConfigurationSummary
                key={view}
                section={section}
                view={view}
                permissions={user?.permissions ?? []}
                sessionKey={`${user?.id}:${session}`}
              />
            ))}
          </div>
        ) : (
          <ConfigurationSummary
            section={section}
            permissions={user?.permissions ?? []}
            sessionKey={`${user?.id}:${session}`}
          />
        )}
        {(section === "mail" || section === "backups") && (
          <SystemOperationsPanel
            section={section}
            sessionKey={`${user?.id}:${session}`}
            permissions={user?.permissions ?? []}
          />
        )}
      </div>
    </AdminSettingsLayout>
  );
}
