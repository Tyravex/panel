import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ConfigurationSection } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { ConfigurationEditor } from "@/features/admin-settings/system/components/ConfigurationEditor";
import { AlertManagementFields } from "@/features/admin-settings/notifications/management/AlertManagementFields";
import {
  configurationOverviewPath,
  configurationTab,
  securityViewFields,
  type SecurityView,
} from "@/features/admin-settings/system/config/configurationViews";

export function AdminConfigurationEditorPage({
  section,
  view,
}: {
  section: ConfigurationSection;
  view?: SecurityView;
}) {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const { t } = useTranslation(),
    user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion);
  return (
    <AdminSettingsLayout
      permissions={permissions}
      activeTab={configurationTab(section)}
    >
      <div className="space-y-5">
        <Link
          to={configurationOverviewPath(section)}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("adminSettings.overview.back")}
        </Link>
        <ConfigurationEditor
          section={section}
          renderFields={
            section === "alerts" ? AlertManagementFields : undefined
          }
          fields={view ? securityViewFields[view] : undefined}
          titleKey={
            view ? `adminSettings.overview.security.${view}.title` : undefined
          }
          permissions={user?.permissions ?? []}
          sessionKey={`${user?.id}:${version}`}
        />
      </div>
    </AdminSettingsLayout>
  );
}
