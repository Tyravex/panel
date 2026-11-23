import { Image, ShieldCheck, UserRound } from "lucide-react";
export const profileTabs = [
  { id: "account", icon: UserRound },
  { id: "security", icon: ShieldCheck },
  { id: "avatar", icon: Image },
] as const;
export type ProfileTab = (typeof profileTabs)[number]["id"];
export function getProfileTab(search: string, hash: string): ProfileTab {
  const tab = new URLSearchParams(search).get("tab");
  if (tab === "security" || tab === "avatar") return tab;
  void hash;
  return "account";
}

export function profileSettingsRedirect(search: string, hash: string) {
  const tab = new URLSearchParams(search).get('tab');
  return tab === "appearance" || (!tab && hash === "#service-appearance")
    ? "/settings?tab=appearance"
    : null;
}
