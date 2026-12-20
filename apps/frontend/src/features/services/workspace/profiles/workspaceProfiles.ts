import type { ServiceSoftwareIdentity } from "@shared/types";
import { getServiceKind } from "../../lib/serviceKind";
import { botProfiles } from "./bots/bot.profiles";
import { gameProfiles } from "./games/game.profiles";
import { minecraftProxyProfile } from "./minecraft/minecraft-proxy.profile";
import { minecraftProfile } from "./minecraft/minecraft.profile";
export type { WorkspaceProfile, WorkspaceProfileId } from "./profile.types";
export const workspaceProfiles = {
  ...botProfiles,
  ...gameProfiles,
  minecraft: minecraftProfile("vanilla"),
};

export function resolveWorkspaceProfile(
  categoryKey?: string | null,
  eggKey?: string | null,
  software?: ServiceSoftwareIdentity | null,
  minecraft = false,
) {
  const category = categoryKey?.trim().toLowerCase();
  if (
    software?.family === "minecraft-proxy" ||
    /^tyravex\.minecraft\.proxy\.(velocity|bungeecord)$/.test(eggKey ?? "")
  )
    return minecraftProxyProfile;
  if (category === "discord_bot") return workspaceProfiles.discord;
  if (category === "telegram_bot") return workspaceProfiles.telegram;
  if (
    minecraft ||
    software?.family === "minecraft" ||
    category === "minecraft" ||
    category === "minecraft_server" ||
    (getServiceKind(category) === "game" &&
      /^tyravex\.minecraft(?:\.|$)/.test(eggKey ?? ""))
  ) {
    const configured = eggKey?.split(".").pop();
    return minecraftProfile(
      software?.detectedEngine ?? software?.engine ?? configured,
    );
  }
  return workspaceProfiles[getServiceKind(category)];
}
