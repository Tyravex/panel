import type { AccountApiScope } from "@shared/types";
export const apiScopeLabels: Record<AccountApiScope, string> = {
  "services:read": "servicesRead",
  "resources:read": "resourcesRead",
  "power:start": "start",
  "power:stop": "stop",
  "power:restart": "restart",
};
export const apiScopePermission = (scope: AccountApiScope) =>
  scope === "services:read"
    ? "service:view"
    : scope === "resources:read"
      ? "service:resources:view"
      : `service:${scope}`;
