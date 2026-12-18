import {
  Settings2,
  Image,
  Boxes,
  Variable,
  Globe,
  ShieldAlert,
  Bell,
} from "lucide-react";
export const settingsSections = [
  { id: "general", icon: Settings2 },
  { id: "notifications", icon: Bell },
  { id: "appearance", icon: Image },
  { id: "software", icon: Boxes },
  { id: "environment", icon: Variable },
  { id: "network", icon: Globe },
  { id: "advanced", icon: ShieldAlert },
] as const;
export type SettingsSection = (typeof settingsSections)[number]["id"];
export function settingsAccessSection(
  section: SettingsSection,
): import("../workspace/service-workspace.types").ServiceSection {
  if (section === "notifications") return "notifications";
  return ["software", "environment", "appearance", "network"].includes(section)
    ? (section as "software" | "environment" | "appearance" | "network")
    : "settings";
}
export function settingsPath(
  id: string,
  section: SettingsSection,
  minecraft = false,
) {
  const base = `/services/${encodeURIComponent(id)}`;
  if (section === "software" && minecraft) return `${base}/version`;
  if (section === "software" || section === "environment")
    return `${base}/${section}`;
  return `${base}/configuration${section === "general" ? "" : `?tab=${section}`}`;
}
