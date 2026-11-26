import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router-dom";

import { AdminSettingsLayout } from "./components/AdminSettingsLayout";
import {
  personalizationPath,
  readSettingsTab,
  settingsTabPath,
} from "./config/settingsNavigation";

import { RegistrationSettingsCard } from "./components/RegistrationSettingsCard";
import { DefaultRoleOverview } from "./users/default-role/components/DefaultRoleOverview";
import { EggUpdateSettingsOverview } from "./eggs/components/EggUpdateSettingsOverview";
import { useAuthStore } from "@/app/store/auth.store";

export const AdminSettingsContent = () => {
  const { t } = useTranslation();

  const activeTab = readSettingsTab(useLocation().search);
  const permissions = useAuthStore((state) => state.user?.permissions);
  if (activeTab === "personalization")
    return <Navigate to={personalizationPath} replace />;
  if (
    ["security", "maintenance", "notifications", "system"].includes(activeTab)
  )
    return <Navigate to={settingsTabPath(activeTab, permissions)} replace />;

  return (
    <AdminSettingsLayout activeTab={activeTab}>
      {activeTab === "users" ? (
        <div className="space-y-6">
          <RegistrationSettingsCard />
          <DefaultRoleOverview />
        </div>
      ) : activeTab === "eggs" ? (
        <EggUpdateSettingsOverview />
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
