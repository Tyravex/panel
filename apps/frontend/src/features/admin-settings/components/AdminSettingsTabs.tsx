import { useTranslation } from "react-i18next";
import { settingsCategories } from "../config/settingsCategories";

import type { AdminSettingsTab } from "../config/settingsNavigation";
import { canReadSettingsTab } from "../config/settingsNavigation";
export type { AdminSettingsTab } from "../config/settingsNavigation";

type AdminSettingsTabsProps = {
  permissions?: readonly string[];
  activeTab: AdminSettingsTab;
  onTabChange: (tab: AdminSettingsTab) => void;
};

export const AdminSettingsTabs = ({
  permissions,
  activeTab,
  onTabChange,
}: AdminSettingsTabsProps) => {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t("adminSettings.tabs.navigationLabel")}
      className="flex gap-1 overflow-x-auto border-b border-white/10"
    >
      {settingsCategories
        .filter(({ id }) => !permissions || canReadSettingsTab(id, permissions))
        .map(({ id, labelKey, icon: Icon }) => {
          const selected = activeTab === id;

          return (
            <button
              key={id}
              type="button"
              aria-current={selected ? "page" : undefined}
              onClick={() => onTabChange(id)}
              className={`flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors lg:min-h-9 lg:py-2 ${
                selected
                  ? "border-primary text-primary"
                  : "border-transparent text-text-secondary hover:text-white"
              }`}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{t(labelKey)}</span>
            </button>
          );
        })}
    </nav>
  );
};
