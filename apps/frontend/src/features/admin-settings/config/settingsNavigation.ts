export const personalizationPath = "/admin/settings/personalization";
export const brandingSettingsPath = personalizationPath + "/branding";
export const themeSettingsPath = personalizationPath + "/themes";
export const usersSettingsPath = "/admin/settings/accounts";
export const defaultRoleSettingsPath = "/admin/settings/users/default-role";
export const eggUpdateSettingsPath = "/admin/eggs/settings";
export const eggUpdateSettingsEditPath = "/admin/eggs/settings/edit";
export const diagnosticsSettingsPath = "/admin/diagnostics";
export const systemOperationsPath = "/admin/operations";
export const settingsTabIds = [
  "overview",
  "accounts",
  "personalization",
  "system",
  "backups",
  "maintenance",
  "notifications",
] as const;
export type AdminSettingsTab = (typeof settingsTabIds)[number];
const allSettingsRead = [
  "settings:read",
  "security:read",
  "system:read",
  "mail:read",
  "backup:read",
  "maintenance:read",
] as const;
/** Category visibility never grants access to the individual sections inside it. */
export const settingsTabPermissions: Record<
  AdminSettingsTab,
  readonly string[]
> = {
  overview: allSettingsRead,
  accounts: ["settings:read", "security:read"],
  personalization: ["settings:read"],
  system: ["system:read", "mail:read"],
  backups: ["backup:read", "system:read"],
  maintenance: ["maintenance:read"],
  notifications: ["system:read"],
};
export const ADMIN_SETTINGS_READ_PERMISSIONS: readonly string[] =
  allSettingsRead;
export function canReadSettingsTab(
  tab: AdminSettingsTab,
  permissions: readonly string[],
) {
  return settingsTabPermissions[tab].some((permission) =>
    permissions.includes(permission),
  );
}
export function settingsTabPath(tab: AdminSettingsTab): string {
  const paths: Record<AdminSettingsTab, string> = {
    overview: "/admin/settings",
    accounts: usersSettingsPath,
    personalization: personalizationPath,
    system: "/admin/settings/system",
    backups: "/admin/settings/backups",
    maintenance: "/admin/settings/maintenance",
    notifications: "/admin/settings/alerts",
  };
  return paths[tab];
}
export function firstSettingsTab(
  permissions: readonly string[],
): AdminSettingsTab | undefined {
  return settingsTabIds.find((tab) => canReadSettingsTab(tab, permissions));
}
export function readSettingsTab(search: string): AdminSettingsTab {
  const tab = new URLSearchParams(search).get("tab");
  if (tab === "users" || tab === "security") return "accounts";
  return settingsTabIds.find((value) => value === tab) ?? "overview";
}
