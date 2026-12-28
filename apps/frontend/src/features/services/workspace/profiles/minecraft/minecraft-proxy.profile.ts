import { serviceProfileIcons } from "@/entities/service/presentation/profileIcons";
import type { WorkspaceProfile } from "../profile.types";
export const minecraftProxyProfile: WorkspaceProfile = {
  id: "minecraft-proxy",
  icon: serviceProfileIcons["minecraft-proxy"],
  color: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  accent: "#38bdf8",
  game: "minecraft",
  sections: [
    "overview",
    "proxy-config",
    "minecraft-extensions",
    "files",
    "backups",
    "schedules",
    "domains",
    "settings",
    "appearance",
    "network",
    "members",
    "operations",
    "sftp",
  ],
  upcoming: [],
  variant: "plugins",
};
