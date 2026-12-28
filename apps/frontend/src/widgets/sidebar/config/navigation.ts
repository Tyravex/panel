import { accountNavigation } from "@/features/navigation/config/accountNavigation";
import {
  Activity,
  Blocks,
  ClipboardList,
  FolderKanban,
  ListTodo,
  Building2,
  Waypoints,
  ServerCog,
  Settings,
  Shield,
  UserRound,
  Users,
  Store,
  MapPinned,
  Layers3,
  Images,
  Upload,
  Library,
  GitBranch,
  Database,
  RefreshCw,
  Clock,
} from "lucide-react";
import {
  ADMIN_SETTINGS_READ_PERMISSIONS,
  diagnosticsSettingsPath,
  eggUpdateSettingsPath,
  systemOperationsPath,
} from "@/features/admin-settings/config/settingsNavigation";
import { networkSidebarItems } from "./networkNavigation";
import { geographySidebarItems } from "./geographyNavigation";
import { updateSidebarItems } from "./updateNavigation";
import { panelUpdatesPath } from "@/features/admin-updates/config/navigation";
import { agentUpdatesPath } from "@/features/nodes/agent/updates/config/navigation";

import type { SidebarSection } from "./navigation.types";
export type { SidebarItem, SidebarSection } from "./navigation.types";

// Preserve existing routes/permissions; disabled items have no path.
export const adminSections: SidebarSection[] = [
  {
    id: "management",
    label: "Management",
    icon: Users,
    items: [
      {
        path: "/admin/users",
        label: "Users",
        icon: UserRound,
        permission: "user:read",
      },
      {
        path: "/admin/roles",
        label: "Roles & Permissions",
        icon: Shield,
        permission: "role:read",
      },
    ],
  },
  {
    id: "infrastructure",
    label: "Infrastructure",
    icon: Building2,
    items: [
      {
        path: "/admin/locations",
        label: "Regions & Locations",
        labelKey: "navigation.regionsandlocations",
        icon: MapPinned,
        permission: ["region:manage", "location:manage"],
        permissionMatch: "any",
        children: geographySidebarItems,
      },
      {
        path: "/admin/nodes",
        label: "Nodes",
        icon: ServerCog,
        permission: "node:read",
      },
      {
        path: "/admin/network/addresses",
        label: "Network",
        icon: Waypoints,
        permission: ["network:read", "domain:read"],
        permissionMatch: "any",
        children: networkSidebarItems,
      },
      {
        path: "/admin/services",
        label: "Services",
        icon: Layers3,
        permission: "service:read:any",
      },
      {
        path: "/admin/artwork",
        label: "Artwork",
        icon: Images,
        permission: "settings:read",
      },
      {
        path: "/admin/database-hosts",
        label: "Database hosts",
        labelKey: "serviceDatabases.hostsTitle",
        icon: Database,
        permission: "service:manage:any",
      },
    ],
  },
  {
    id: "eggs",
    label: "Eggs System",
    icon: FolderKanban,
    items: [
      {
        path: "/admin/eggs",
        label: "Egg Library",
        icon: Library,
        permission: "egg:read",
        end: true,
      },
      {
        path: "/admin/eggs/import",
        label: "Import Eggs",
        icon: Upload,
        permission: ["egg:read", "egg:import"],
      },
      {
        path: "/admin/eggs/repositories",
        label: "Egg Repositories",
        icon: GitBranch,
        permission: "egg:read",
      },
      {
        path: "/admin/eggs/tags",
        label: "Egg Tags",
        icon: FolderKanban,
        permission: "egg:read",
      },
      {
        path: eggUpdateSettingsPath,
        label: "Catalog settings",
        labelKey: "adminSettings.workspace.eggSettings",
        icon: Settings,
        permission: "settings:read",
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    icon: Activity,
    items: [
      {
        path: systemOperationsPath,
        label: "System operations",
        labelKey: "adminSettings.workspace.operations.title",
        icon: Clock,
        permission: ["system:read", "backup:read", "mail:read"],
        permissionMatch: "any",
      },
      { label: "Jobs", icon: ListTodo },
    ],
  },
  {
    id: "plugins",
    label: "Plugins",
    icon: Blocks,
    items: [
      {
        path: "/admin/plugins",
        label: "Plugins",
        icon: Blocks,
        permission: "plugin:read",
      },
      {
        path: "/admin/plugins/marketplace",
        label: "Marketplace",
        icon: Store,
        permission: "plugin:read",
      },
    ],
  },
  {
    id: "system",
    label: "System",
    icon: Settings,
    items: [
      {
        path: "/admin/settings",
        label: "Settings",
        icon: Settings,
        permission: ADMIN_SETTINGS_READ_PERMISSIONS,
        permissionMatch: "any",
        excludeActivePaths: [diagnosticsSettingsPath],
      },
      {
        path: diagnosticsSettingsPath,
        label: "Diagnostics",
        icon: Activity,
        permission: "system:read",
      },
      {
        path: "/admin/audit",
        label: "Audit Logs",
        icon: ClipboardList,
        permission: "audit:read",
      },
    ],
  },
  {
    id: "updates",
    label: "Updates",
    icon: RefreshCw,
    items: [
      {
        path: panelUpdatesPath,
        label: "Panel",
        labelKey: "adminNodes.updates.inventory.panel",
        icon: RefreshCw,
        permission: "settings:read",
        excludeActivePaths: [agentUpdatesPath],
        children: updateSidebarItems,
      },
      {
        path: agentUpdatesPath,
        label: "Agents",
        labelKey: "adminNodes.updates.inventory.agents",
        icon: ServerCog,
        permission: "node:read",
      },
    ],
  },
];

export const accountSection: SidebarSection = {
  id: "account",
  label: "Account",
  icon: UserRound,
  items: [...accountNavigation],
};
