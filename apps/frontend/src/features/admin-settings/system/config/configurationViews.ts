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
  return ["mail", "backups", "operations", "resources", "updates"].includes(
    section,
  )
    ? `/admin/settings/system/${section}`
    : `/admin/settings/${section}`;
}
export function configurationEditPath(
  section: ConfigurationSection,
  view?: SecurityView,
) {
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
