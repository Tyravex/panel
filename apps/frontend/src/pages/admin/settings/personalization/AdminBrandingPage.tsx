import { useAuthStore } from "@/shared/session/model/auth.store";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { personalizationPath } from "@/features/admin-settings/config/settingsNavigation";
import { BrandingSettingsCard } from "@/features/admin-settings/branding/components/BrandingSettingsCard";
export function AdminBrandingPage() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const { t } = useTranslation();
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="personalization">
      <Link
        to={personalizationPath}
        className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {t("adminSettings.personalization.back")}
      </Link>
      <BrandingSettingsCard onDirtyChange={setDirty} />
    </AdminSettingsLayout>
  );
}
