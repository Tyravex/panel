import { useAuthStore } from "@/app/store/auth.store";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { settingsTabPath } from "@/features/admin-settings/config/settingsNavigation";
import { EggUpdateSettingsEditor } from "@/features/admin-settings/eggs/components/EggUpdateSettingsEditor";
export function AdminEggUpdatesPage() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const { t } = useTranslation(),
    [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="eggs">
      <div className="space-y-5">
        <Link
          to={settingsTabPath("eggs")}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("adminSettings.overview.back")}
        </Link>
        <EggUpdateSettingsEditor onDirtyChange={setDirty} />
      </div>
    </AdminSettingsLayout>
  );
}
