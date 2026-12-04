import type { MinecraftExtensionAgentPlan } from "./minecraft-extensions.types";

export const MINECRAFT_TOOL_READS = [
  "minecraft.status.read",
  "minecraft.config.read",
  "minecraft.worlds.read",
  "minecraft.players.read",
  "minecraft.icon.read",
  "minecraft.diagnostics.read",
  "minecraft.extensions.read",
] as const;
export const MINECRAFT_TOOL_WRITES = [
  "minecraft.config.save",
  "minecraft.controls.save",
  "minecraft.icon.save",
  "minecraft.world.create",
  "minecraft.world.clone",
  "minecraft.world.activate",
  "minecraft.world.delete",
  "minecraft.world.import",
  "minecraft.world.export",
  "minecraft.player.action",
  "minecraft.recovery.acknowledge",
  "minecraft.extensions.apply",
] as const;
export type MinecraftToolRead = (typeof MINECRAFT_TOOL_READS)[number];
export type MinecraftToolWrite = (typeof MINECRAFT_TOOL_WRITES)[number];
export interface MinecraftToolInput {
  revision?: string;
  values?: Record<string, string>;
  name?: string;
  target?: string;
  source?: string;
  seed?: string;
  action?:
    | "whitelist-add"
    | "whitelist-remove"
    | "ban"
    | "pardon"
    | "kick"
    | "op"
    | "deop"
    | "teleport"
    | "gamemode"
    | "heal"
    | "feed"
    | "give";
  reason?: string;
  uuid?: string;
  contentBase64?: string;
  enabled?: boolean;
  confirmation?: string;
  extensionPlan?: MinecraftExtensionAgentPlan;
}
export interface MinecraftPlayerStatus {
  state: "online" | "stopped" | "unavailable";
  online: number | null;
  max: number | null;
  measuredAt: string;
  version?: string;
}

export interface MinecraftServerIcon {
  contentBase64: string;
  revision: string;
}
export interface MinecraftPropertyField {
  key: string;
  type: "boolean" | "integer" | "text" | "select";
  category: "gameplay" | "world" | "players" | "performance" | "presentation";
  options?: string[];
  min?: number;
  max?: number;
  maxLength?: number;
}
export interface MinecraftConfigurationView {
  fields: MinecraftPropertyField[];
  revision: string;
  values: Record<string, string>;
  controlsEnabled: boolean;
  restartRequired: boolean;
}
export interface MinecraftWorld {
  name: string;
  active: boolean;
  generated: boolean;
  bytes: number;
  dimensions: string[];
  modifiedAt: string;
}
export interface MinecraftWorldsView {
  revision: string;
  worlds: MinecraftWorld[];
  generators?: string[];
  templates?: MinecraftWorldTemplate[];
}
export interface MinecraftWorldTemplate {
  id: string;
  version: string;
  kind: "map" | "plugin-mode";
  available: boolean;
  source?: string;
  engines?: string[];
  reason?: string;
  minGameVersion?: string;
}
export interface MinecraftPlayer {
  name: string;
  uuid: string | null;
  online: boolean | null;
  whitelisted: boolean;
  banned: boolean;
  operator: boolean;
}
export interface MinecraftPlayersView {
  revision: string;
  players: MinecraftPlayer[];
  live: boolean;
}
export interface MinecraftToolsAvailability {
  serviceId: string;
  serviceName: string;
  agentReady: boolean;
  installed: boolean;
  canManage: boolean;
  canModerate: boolean;
  canOp: boolean;
  canDeleteWorld: boolean;
  canTeleport?: boolean;
  canGameplay?: boolean;
  canGive?: boolean;
}
