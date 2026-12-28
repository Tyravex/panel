import type { ServiceSoftwareIdentity } from "@shared/types";
import { getServiceKind } from "../lib/serviceKind";

export type ServiceProfileId =
  | "discord"
  | "telegram"
  | "bot"
  | "minecraft-proxy"
  | "minecraft"
  | "game"
  | "voice"
  | "other";

/** Shared classification for artwork and workspaces; navigation stays in the workspace feature. */
export function resolveServiceProfileId(
  categoryKey?: string | null,
  eggKey?: string | null,
  software?: ServiceSoftwareIdentity | null,
  minecraft = false,
): ServiceProfileId {
  const category = categoryKey?.trim().toLowerCase();
  if (
    software?.family === "minecraft-proxy" ||
    /^tyravex\.minecraft\.proxy\.(velocity|bungeecord)$/.test(eggKey ?? "")
  )
    return "minecraft-proxy";
  if (category === "discord_bot") return "discord";
  if (category === "telegram_bot") return "telegram";
  if (
    minecraft ||
    software?.family === "minecraft" ||
    category === "minecraft" ||
    category === "minecraft_server" ||
    (getServiceKind(category) === "game" &&
      /^tyravex\.minecraft(?:\.|$)/.test(eggKey ?? ""))
  )
    return "minecraft";
  return getServiceKind(category);
}
