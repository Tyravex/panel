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
  if (section === "security") return "/admin/settings/accounts";
  if (section === "backups" || section === "operations")
    return "/admin/settings/backups";
  return ["mail", "resources"].includes(section)
    ? `/admin/settings/system/${section}`
    : `/admin/settings/${section}`;
}
export function configurationEditPath(
  section: ConfigurationSection,
  view?: SecurityView,
) {
  if (section === "updates") return "/admin/updates/settings";
  return section === "security"
    ? `/admin/settings/security/${view ?? "login"}`
    : section === "backups"
      ? "/admin/settings/backups/edit"
      : section === "operations"
        ? "/admin/settings/backups/retention/edit"
        : `${configurationOverviewPath(section)}/edit`;
}
export function configurationTab(section: ConfigurationSection) {
  if (section === "updates") return "system";
  if (section === "security") return "accounts";
  if (section === "backups" || section === "operations") return "backups";
  return section === "mail" || section === "resources"
    ? "system"
    : section === "alerts"
      ? "notifications"
      : section;
}
