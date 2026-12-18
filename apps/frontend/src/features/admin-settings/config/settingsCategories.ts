import {
  Archive,
  Bell,
  LayoutDashboard,
  Palette,
  Settings,
  Users,
  Wrench,
} from "lucide-react";

/** Use one presentation catalog for the category list and settings tabs. */
export const settingsCategories = [
  {
    id: "overview",
    labelKey: "adminSettings.workspace.tabs.overview",
    icon: LayoutDashboard,
  },
  {
    id: "accounts",
    labelKey: "adminSettings.workspace.tabs.accounts",
    icon: Users,
  },
  {
    id: "personalization",
    labelKey: "adminSettings.tabs.personalization",
    icon: Palette,
  },
  { id: "system", labelKey: "adminSettings.tabs.system", icon: Settings },
  {
    id: "backups",
    labelKey: "adminSettings.workspace.tabs.backups",
    icon: Archive,
  },
  {
    id: "maintenance",
    labelKey: "adminSettings.tabs.maintenance",
    icon: Wrench,
  },
  {
    id: "notifications",
    labelKey: "adminSettings.tabs.notifications",
    icon: Bell,
  },
] as const;
