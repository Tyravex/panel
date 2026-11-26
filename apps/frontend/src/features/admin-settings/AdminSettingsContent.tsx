import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router-dom";

import { AdminSettingsLayout } from "./components/AdminSettingsLayout";
import {
  personalizationPath,
  readSettingsTab,
} from "./config/settingsNavigation";

import { RegistrationSettingsCard } from "./components/RegistrationSettingsCard";
import { DefaultRoleSettingsCard } from "./components/DefaultRoleSettingsCard";
import { EggUpdateSettingsCard } from "./components/EggUpdateSettingsCard";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";

export const AdminSettingsContent = () => {
  const { t } = useTranslation();

  const activeTab = readSettingsTab(useLocation().search);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  if (activeTab === "personalization")
    return <Navigate to={personalizationPath} replace />;

  return (
    <AdminSettingsLayout activeTab={activeTab}>
      {activeTab === "users" ? (
        <div className="space-y-6">
          <RegistrationSettingsCard />
          <DefaultRoleSettingsCard onDirtyChange={setDirty} />
        </div>
      ) : activeTab === "eggs" ? (
        <EggUpdateSettingsCard onDirtyChange={setDirty} />
      ) : (
        <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center">
          <p className="text-sm text-text-secondary">
            {t("adminSettings.comingSoon")}
          </p>
        </section>
      )}
    </AdminSettingsLayout>
  );
};
