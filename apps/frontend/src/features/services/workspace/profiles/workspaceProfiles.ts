import type { ServiceSoftwareIdentity } from "@shared/types";
import { resolveServiceProfileId } from "@/entities/service/model/profileIdentity";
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
  const profile = resolveServiceProfileId(
    categoryKey,
    eggKey,
    software,
    minecraft,
  );
  if (profile === "minecraft-proxy") return minecraftProxyProfile;
  if (profile === "minecraft") {
    const configured = eggKey?.split(".").pop();
    return minecraftProfile(
      software?.detectedEngine ?? software?.engine ?? configured,
    );
  }
  return workspaceProfiles[profile];
}
