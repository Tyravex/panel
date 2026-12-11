import { RBAC_V2_PERMISSION_GROUPS } from "@shared/types";
import type { RolePermission } from "../api/adminRolesApi";
import { getFrontendPlugins } from "@/features/plugins/sdk/registry";
const groups = Object.entries(RBAC_V2_PERMISSION_GROUPS);
const known = new Set<string>(groups.flatMap(([, names]) => [...names]));
export const permissionTranslationKey = (name: string) => name.replaceAll(":", "_");
export const isCatalogPermission = (name: string) => known.has(name);
/** Group only records returned by the API; never synthesize database permission IDs. */
export function groupRolePermissions(permissions: RolePermission[]): {
    id: string;
    permissions: RolePermission[];
}[] {
    const definitions = [...groups.map(([id, names]) => ({ id, permissions: names as readonly string[] })), ...getFrontendPlugins().flatMap(plugin => plugin.roles?.groups ?? [])];
    const assigned = new Set(definitions.flatMap(group => [...group.permissions]));
    return [...definitions.map(group => ({ id: group.id, permissions: permissions.filter(permission => group.permissions.includes(permission.name)) })), { id: "other", permissions: permissions.filter(permission => !assigned.has(permission.name)) }].filter(group => group.permissions.length > 0);
}
