export const MINECRAFT_PROXY_ENGINES = ["velocity", "bungeecord"] as const;
export type MinecraftProxyEngine = (typeof MINECRAFT_PROXY_ENGINES)[number];

/** Endpoints are resolved from authorized panel services, never arbitrary client URLs. */
export interface MinecraftProxyBackend {
  serviceId: string;
  name: string;
  host: string;
  port: number;
}
export interface MinecraftProxySettings {
  engine: MinecraftProxyEngine;
  motd: string;
  maxPlayers: number;
  backends: MinecraftProxyBackend[];
  fallback: string[];
}
export interface MinecraftProxyArtifact {
  engine: MinecraftProxyEngine;
  version: string;
  url: string;
  sha256: string;
  bytes: number;
}
export interface ServiceMinecraftProxyProject {
  kind: "minecraft-proxy";
  subdirectory: ".";
  javaMajor: 25;
  hostPort: number;
  hostIp?: string;
  artifact: MinecraftProxyArtifact;
  proxy: MinecraftProxySettings;
}
export interface SaveMinecraftProxyConfiguration {
  expectedUpdatedAt: string;
  version: string;
  build?: string;
  motd: string;
  maxPlayers: number;
  backends: { serviceId: string; name: string }[];
  fallback: string[];
}
export interface MinecraftProxyView {
  engine: MinecraftProxyEngine;
  editable: boolean;
  installed: boolean;
  expectedUpdatedAt: string;
  allocatedPort: number | null;
  versions: string[];
  configuration:
    (SaveMinecraftProxyConfiguration & { artifactVersion: string }) | null;
  candidates: { id: string; name: string; nodeName: string | null }[];
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function isMinecraftProxyArtifact(
  value: unknown,
): value is MinecraftProxyArtifact {
  if (
    !record(value) ||
    Object.keys(value).some(
      (key) => !["engine", "version", "url", "sha256", "bytes"].includes(key),
    ) ||
    typeof value.version !== "string" ||
    !/^[A-Za-z0-9_.+\-]{1,80}$/.test(value.version) ||
    typeof value.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.sha256) ||
    !Number.isSafeInteger(value.bytes) ||
    Number(value.bytes) < 1 ||
    Number(value.bytes) > 512 * 1048576 ||
    typeof value.url !== "string"
  )
    return false;
  if (value.engine === "velocity")
    return new RegExp(
      `^https://fill-data\\.papermc\\.io/v1/objects/${value.sha256}/[A-Za-z0-9_.+\\-]+\\.jar$`,
    ).test(value.url);
  return (
    value.engine === "bungeecord" &&
    /^b\d+$/.test(value.version) &&
    value.url ===
      `https://github.com/SpigotMC/BungeeCord/releases/download/build/${value.version}/BungeeCord.jar`
  );
}
export function isMinecraftProxySettings(
  value: unknown,
): value is MinecraftProxySettings {
  if (
    !record(value) ||
    Object.keys(value).some(
      (key) =>
        !["engine", "motd", "maxPlayers", "backends", "fallback"].includes(key),
    ) ||
    !MINECRAFT_PROXY_ENGINES.includes(value.engine as MinecraftProxyEngine) ||
    typeof value.motd !== "string" ||
    value.motd.length > 300 ||
    /[\x00-\x1f\x7f]/.test(value.motd) ||
    !Number.isSafeInteger(value.maxPlayers) ||
    Number(value.maxPlayers) < 1 ||
    Number(value.maxPlayers) > 10000 ||
    !Array.isArray(value.backends) ||
    value.backends.length > 32 ||
    !Array.isArray(value.fallback) ||
    value.fallback.length > 32
  )
    return false;
  const names = new Set<string>(),
    ids = new Set<string>();
  for (const row of value.backends) {
    if (
      !record(row) ||
      Object.keys(row).some(
        (key) => !["serviceId", "name", "host", "port"].includes(key),
      ) ||
      typeof row.serviceId !== "string" ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(row.serviceId) ||
      typeof row.name !== "string" ||
      !/^[a-z][a-z0-9_-]{0,31}$/.test(row.name) ||
      ["try", "forced-hosts", "servers"].includes(row.name) ||
      typeof row.host !== "string" ||
      !/^[A-Za-z0-9.:\-]{1,253}$/.test(row.host) ||
      row.host.startsWith("-") ||
      !Number.isSafeInteger(row.port) ||
      Number(row.port) < 1024 ||
      Number(row.port) > 65535 ||
      names.has(row.name) ||
      ids.has(row.serviceId)
    )
      return false;
    names.add(row.name);
    ids.add(row.serviceId);
  }
  return (
    value.fallback.every(
      (name) => typeof name === "string" && names.has(name),
    ) &&
    new Set(value.fallback).size === value.fallback.length &&
    (!value.backends.length || value.fallback.length > 0)
  );
}
