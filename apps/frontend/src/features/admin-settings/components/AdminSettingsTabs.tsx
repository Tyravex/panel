import {
  Bell,
  Settings,
  Shield,
  Users,
  Package,
  Palette,
  Wrench,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import type { AdminSettingsTab } from "../config/settingsNavigation";
import { canReadSettingsTab } from "../config/settingsNavigation";
export type { AdminSettingsTab } from "../config/settingsNavigation";

type AdminSettingsTabsProps = {
  permissions?: readonly string[];
  activeTab: AdminSettingsTab;
  onTabChange: (tab: AdminSettingsTab) => void;
};

const tabs = [
  { id: "eggs", labelKey: "eggs.settingsTab", icon: Package },
  { id: "users", labelKey: "adminSettings.tabs.users", icon: Users },
  {
    id: "personalization",
    labelKey: "adminSettings.tabs.personalization",
    icon: Palette,
  },
  { id: "security", labelKey: "adminSettings.tabs.security", icon: Shield },
  {
    id: "maintenance",
    labelKey: "adminSettings.tabs.maintenance",
    icon: Wrench,
  },
  { id: "system", labelKey: "adminSettings.tabs.system", icon: Settings },
  {
    id: "notifications",
    labelKey: "adminSettings.tabs.notifications",
    icon: Bell,
  },
] as const;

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
      {tabs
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
