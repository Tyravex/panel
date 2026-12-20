export { getServiceKind, type ServiceKind } from "../lib/serviceKind";

export interface WorkspaceService {
  access?: import("@shared/types").ServiceAccessSummary;
  id: string;
  isMinecraft?: boolean;
  name: string;
  description?: string | null;
  connectionAddress?: string | null;
  category?: { key: string; name: string } | null;
  installStatus?: string | null;
  memoryMb?: number | null;
  cpuPercent?: number | null;
  diskMb?: number | null;
  egg?: { key: string; name?: string; version?: string } | null;
}

export type ServiceSection =
  | "proxy-config"
  | "notifications"
  | "appearance"
  | "network"
  | "members"
  | "databases"
  | "operations"
  | "sftp"
  | "minecraft-extensions"
  | "minecraft-modpacks"
  | "worlds"
  | "minecraft-config"
  | "minecraft-identity"
  | "minecraft-diagnostics"
  | "software"
  | "domains"
  | "overview"
  | "console"
  | "files"
  | "extensions"
  | "players"
  | "channels"
  | "permissions"
  | "environment"
  | "logs"
  | "modules"
  | "backups"
  | "schedules"
  | "settings";
