import type { User } from "@/entities/User";
import { getFrontendPlugins } from "@/features/plugins/sdk/registry";

export type PermissionMatch = "all" | "any";
export function matchesPermissions(
  permissions: readonly string[],
  required: string | readonly string[],
  match: PermissionMatch = "all",
): boolean {
  const names = typeof required === "string" ? [required] : required;
  return match === "any"
    ? names.some((name) => permissions.includes(name))
    : names.every((name) => permissions.includes(name));
}

// Keep the administration entry point aligned with permission-gated admin routes.
const ADMIN_ACCESS_PERMISSIONS = [
  "service:read:any",
  "service:create",
  "service:manage:any",
  "service:transfer:any",
  "service:install:any",
  "egg:read",
  "egg:import",
  "egg:manage",
  "egg-repository:manage",
  "egg-repository:sync",
  "node:manage",
  "region:manage",
  "location:manage",
  "node:read",
  "network:read",
  "domain:read",
  "plugin:read",
  "user:read",
  "user:manage",
  "role:manage",
  "plugin:manage",
  "user:create",
  "role:read",
  "role:assign",
  "audit:read",
  "settings:read",
  "maintenance:read",
  "security:read",
  "system:read",
  "mail:read",
  "backup:read",
] as const;

export const hasAdminAccess = (user: User | null | undefined): boolean => {
  if (!user) return false;
  return [...ADMIN_ACCESS_PERMISSIONS, ...getFrontendPlugins().flatMap(plugin => plugin.adminAccessPermissions ?? [])].some((permission) =>
    user.permissions.includes(permission),
  );
};
