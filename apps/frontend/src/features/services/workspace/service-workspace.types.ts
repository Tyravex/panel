export { getServiceKind, type ServiceKind } from "@/entities/service/lib/serviceKind";

export type { WorkspaceService } from "@/entities/service/model/types";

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
