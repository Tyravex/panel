import type { LucideIcon } from "lucide-react";
import type { PermissionMatch } from "@/shared/lib/permissions/matchesPermissions";

export type SidebarItem = {
  path?: string;
  label: string;
  labelKey?: string;
  icon: LucideIcon;
  permission?: string | readonly string[];
  permissionMatch?: PermissionMatch;
  excludeActivePaths?: readonly string[];
  ownerOnly?: boolean;
  end?: boolean;
  children?: SidebarItem[];
};
export type SidebarSection = {
  id: string;
  label: string;
  icon: LucideIcon;
  items: SidebarItem[];
};
