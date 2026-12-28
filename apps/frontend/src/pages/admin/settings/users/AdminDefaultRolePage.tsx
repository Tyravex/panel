import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { usersSettingsPath } from "@/features/admin-settings/config/settingsNavigation";
import { DefaultRoleEditor } from "@/features/admin-settings/users/default-role/components/DefaultRoleEditor";

export function AdminDefaultRolePage() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="accounts">
      <div className="space-y-5">
        <Link
          to={usersSettingsPath}
          className="inline-flex items-center gap-2 rounded-lg text-sm text-text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("adminSettings.defaultRoleOverview.back")}
        </Link>
        <DefaultRoleEditor
          key={`${user?.id}:${version}`}
          canManage={user?.permissions.includes("settings:manage") === true}
          onDirtyChange={setDirty}
        />
      </div>
    </AdminSettingsLayout>
  );
}
