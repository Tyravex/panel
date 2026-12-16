import type { PluginManagedRole } from "../plugins/plugin-managed-role.types";

export type RolePermission = { id: string; name: string };

export type RoleDefinition = {
  id: string;
  name: string;
  permissions: RolePermission[];
  management?: PluginManagedRole | null;
};

export type AdminRole = RoleDefinition & { _count: { users: number } };

export type RoleInput = { name: string; permissionIds: string[] };

export type DefaultRole = {
  id: string;
  name: string;
};
