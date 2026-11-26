export const personalizationPath = "/admin/settings/personalization";
export const brandingSettingsPath = `${personalizationPath}/branding`;
export const themeSettingsPath = `${personalizationPath}/themes`;
export const settingsTabIds = [
  "users",
  "eggs",
  "personalization",
  "security",
  "system",
  "notifications",
] as const;
export type AdminSettingsTab = (typeof settingsTabIds)[number];
export function settingsTabPath(tab: AdminSettingsTab): string {
  return tab === "personalization"
    ? personalizationPath
    : `/admin/settings?tab=${tab}`;
}
export function readSettingsTab(search: string): AdminSettingsTab {
  const tab = new URLSearchParams(search).get("tab");
  return settingsTabIds.find((value) => value === tab) ?? "users";
}
