import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  settingsTabPath,
  type AdminSettingsTab,
} from "../config/settingsNavigation";
import { AdminSettingsTabs } from "./AdminSettingsTabs";
export function AdminSettingsLayout({
  activeTab,
  permissions,
  children,
}: {
  activeTab: AdminSettingsTab;
  permissions: readonly string[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold">{t("adminSettings.title")}</h1>
        <p className="mt-1 text-sm text-text-secondary">
          {t("adminSettings.description")}
        </p>
      </header>
      <AdminSettingsTabs
        permissions={permissions}
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (tab !== activeTab)
            void navigate(settingsTabPath(tab, permissions));
        }}
      />
      {children}
    </div>
  );
}
