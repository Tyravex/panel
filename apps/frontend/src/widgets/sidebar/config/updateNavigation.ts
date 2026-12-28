import {
  History,
  LayoutDashboard,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import { updateViewPath } from "@/features/admin-updates/config/navigation";
import type { SidebarItem } from "./navigation.types";
export const updateSidebarItems: SidebarItem[] = [
  {
    path: updateViewPath("overview"),
    label: "Overview",
    labelKey: "panelUpdates.workspace.tabs.overview",
    icon: LayoutDashboard,
    permission: "settings:read",
    end: true,
  },
  {
    path: updateViewPath("history"),
    label: "Deployment history",
    labelKey: "panelUpdates.workspace.tabs.history",
    icon: History,
    permission: "settings:read",
  },
  {
    path: updateViewPath("settings"),
    label: "General settings",
    labelKey: "panelUpdates.workspace.tabs.settings",
    icon: Settings2,
    permission: "settings:read",
  },
  {
    path: updateViewPath("advanced"),
    label: "Advanced settings",
    labelKey: "panelUpdates.workspace.tabs.advanced",
    icon: SlidersHorizontal,
    permission: "settings:read",
  },
];
