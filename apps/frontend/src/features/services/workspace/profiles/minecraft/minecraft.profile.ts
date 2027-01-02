import { serviceProfileIcons } from "@/entities/service/presentation/profileIcons";
import { minecraftExtensionSupport } from "@shared/types";
import { type MinecraftVariant, type WorkspaceProfile } from "../profile.types";
const variants: Record<string, MinecraftVariant> = {
  vanilla: "vanilla",
  paper: "plugins",
  folia: "plugins",
  canvas: "plugins",
  spongevanilla: "plugins",
  arclight: "modded",
  spigot: "plugins",
  purpur: "plugins",
  fabric: "modded",
  quilt: "modded",
  forge: "modded",
  neoforge: "modded",
};
export function minecraftProfile(engine?: string | null): WorkspaceProfile {
  const extensions = minecraftExtensionSupport(engine);
  return {
    id: "minecraft",
    icon: serviceProfileIcons.minecraft,
    color: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    accent: "#34d399",
    sections: [
      "overview",
      "worlds",
      "players",
      "minecraft-config",
      "minecraft-identity",
      "minecraft-diagnostics",
      "files",
      "software",
      "backups",
      "schedules",
      "domains",
      "settings",
      "appearance",
      "network",
      ...(extensions ? ["minecraft-extensions" as const] : []),
      ...(extensions?.modpacks ? ["minecraft-modpacks" as const] : []),
      "members",
      "databases",
      "operations",
      "sftp",
    ],
    upcoming: [],
    variant: engine ? (variants[engine] ?? "custom") : "vanilla",
    game: "minecraft",
  };
}
