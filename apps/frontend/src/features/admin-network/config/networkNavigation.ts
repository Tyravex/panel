export const NETWORK_READ_PERMISSIONS = [
  "network:read",
  "domain:read",
] as const;
export const networkViews = [
  "overview",
  "addresses",
  "ports",
  "domains",
  "diagnostics",
] as const;
export type NetworkView = (typeof networkViews)[number];
export const networkPath = (view: NetworkView) => `/admin/network/${view}`;
export const canReadNodeNetwork = (permissions: readonly string[]) =>
  permissions.includes("node:read") && permissions.includes("network:read");
export const canManageNodeNetwork = (permissions: readonly string[]) =>
  canReadNodeNetwork(permissions) &&
  permissions.includes("node:manage") &&
  permissions.includes("network:manage");

export function networkDefaultPath(permissions: readonly string[]) {
  if (canReadNodeNetwork(permissions)) return networkPath("addresses");
  return networkPath(
    permissions.includes("domain:read") ? "domains" : "overview",
  );
}
