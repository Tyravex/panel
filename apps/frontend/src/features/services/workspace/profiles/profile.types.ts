import type { LucideIcon } from "lucide-react";
import type { ServiceSection } from "../service-workspace.types";
export type WorkspaceProfileId =
  | "discord"
  | "telegram"
  | "bot"
  | "minecraft-proxy"
  | "minecraft"
  | "game"
  | "voice"
  | "other";
export type MinecraftVariant = "vanilla" | "plugins" | "modded" | "custom";
export interface WorkspaceProfile {
  id: WorkspaceProfileId;
  icon: LucideIcon;
  color: string;
  accent: string;
  sections: ServiceSection[];
  upcoming: ServiceSection[];
  variant?: MinecraftVariant;
  game?: string;
}
export const commonSections: ServiceSection[] = [
  "overview",
  "files",
  "environment",
  "software",
  "backups",
  "schedules",
  "domains",
  "settings",
  "appearance",
  "network",
  "members",
  "databases",
  "operations",
  "sftp",
];
