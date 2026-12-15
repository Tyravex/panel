import type { ConfigurationSection } from "@shared/types";

export type SecurityView = "login" | "sessions" | "mfa" | "accounts";
export const securityViews: readonly SecurityView[] = [
  "login",
  "sessions",
  "mfa",
  "accounts",
];
export const securityViewFields: Record<SecurityView, readonly string[]> = {
  login: ["loginIpLimit", "loginAccountLimit", "loginWindowMinutes"],
  sessions: [
    "maxIdleMinutes",
    "maxConcurrentSessions",
    "absoluteLifetimeHours",
  ],
  mfa: ["mfaEnabled", "requireAdminMfa", "mfaGraceHours"],
  accounts: ["requireVerifiedEmailForInstall"],
};
export function configurationOverviewPath(section: ConfigurationSection) {
  if (section === "updates") return "/admin/updates/settings";
  return ["mail", "backups", "operations", "resources"].includes(section)
    ? `/admin/settings/system/${section}`
    : `/admin/settings/${section}`;
}
export function configurationEditPath(
  section: ConfigurationSection,
  view?: SecurityView,
) {
  if (section === "updates") return "/admin/updates/settings";
  return section === "security"
    ? `${configurationOverviewPath(section)}/${view ?? "login"}`
    : `${configurationOverviewPath(section)}/edit`;
}
export function configurationTab(section: ConfigurationSection) {
  if (section === "updates") return "system";
  return section === "mail" ||
    section === "backups" ||
    section === "operations" ||
    section === "resources"
    ? "system"
    : section === "alerts"
      ? "notifications"
      : section;
}
