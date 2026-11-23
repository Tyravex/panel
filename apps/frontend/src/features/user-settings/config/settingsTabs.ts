import { Bell, Clock3, Palette, Tags } from "lucide-react";
export const settingsTabs = [
  { id: "notifications", icon: Bell },
  { id: "appearance", icon: Palette },
  { id: "session", icon: Clock3 },
  { id: "egg-tags", icon: Tags },
] as const;
export type SettingsTab = (typeof settingsTabs)[number]["id"];
export function getSettingsTab(search: string): SettingsTab {
  const requested = new URLSearchParams(search).get("tab");
  return (
    settingsTabs.find((tab) => tab.id === requested)?.id ?? "notifications"
  );
}
