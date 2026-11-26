export const personalizationPath = "/admin/settings/personalization";
export const brandingSettingsPath = `${personalizationPath}/branding`;
export const themeSettingsPath = `${personalizationPath}/themes`;
export const usersSettingsPath = "/admin/settings?tab=users";
export const defaultRoleSettingsPath = "/admin/settings/users/default-role";
export const eggUpdateSettingsPath = "/admin/settings/eggs/automatic-updates";
export const diagnosticsSettingsPath = "/admin/settings/system/diagnostics";
export const settingsTabIds = [
  "users",
  "eggs",
  "personalization",
  "security",
  "maintenance",
  "system",
  "notifications",
] as const;
export type AdminSettingsTab = (typeof settingsTabIds)[number];
export const settingsTabPermissions: Record<
  AdminSettingsTab,
  readonly string[]
> = {
  users: ["settings:read"],
  eggs: ["settings:read"],
  personalization: ["settings:read"],
  security: ["security:read"],
  maintenance: ["maintenance:read"],
  system: ["system:read", "mail:read", "backup:read"],
  notifications: ["system:read"],
};
export const ADMIN_SETTINGS_READ_PERMISSIONS: readonly string[] = [
  ...new Set(Object.values(settingsTabPermissions).flat()),
];
export function canReadSettingsTab(
  tab: AdminSettingsTab,
  permissions: readonly string[],
) {
  return settingsTabPermissions[tab].some((permission) =>
    permissions.includes(permission),
  );
}
export function settingsTabPath(
  tab: AdminSettingsTab,
  permissions?: readonly string[],
): string {
  if (tab === "system" && permissions && !permissions.includes("system:read"))
    return permissions.includes("mail:read")
      ? "/admin/settings/system/mail"
      : "/admin/settings/system/backups";
  if (tab === "system") return "/admin/settings/system";
  if (tab === "security" || tab === "maintenance")
    return `/admin/settings/${tab}`;
  if (tab === "notifications") return "/admin/settings/alerts";
  return tab === "personalization"
    ? personalizationPath
    : `/admin/settings?tab=${tab}`;
}
export function firstSettingsTab(
  permissions: readonly string[],
): AdminSettingsTab | undefined {
  return settingsTabIds.find((tab) => canReadSettingsTab(tab, permissions));
}
export function readSettingsTab(search: string): AdminSettingsTab {
  const tab = new URLSearchParams(search).get("tab");
  return settingsTabIds.find((value) => value === tab) ?? "users";
}
