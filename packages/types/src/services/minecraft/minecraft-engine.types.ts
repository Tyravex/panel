import { isReviewedSpongeVanillaArtifact } from "./spongevanilla-recipe";
import { isReviewedArclightArtifact } from "./arclight-profiles";

/** A server engine selects a trusted installer, never a command supplied by an Egg. */
export const MINECRAFT_INSTALL_ENGINES = [
  "vanilla",
  "paper",
  "folia",
  "canvas",
  "spongevanilla",
  "arclight",
  "spigot",
  "purpur",
  "fabric",
  "quilt",
  "forge",
  "neoforge",
] as const;
export type MinecraftInstallEngine = (typeof MINECRAFT_INSTALL_ENGINES)[number];

/** Immutable upstream recipe captured before dispatching an installation. */
export interface MinecraftSoftwareArtifact {
  engine: Exclude<MinecraftInstallEngine, "vanilla">;
  version: string;
  url: string;
  sha256?: string;
  bytes?: number;
  loader?: string;
  installer?: string;
  gameVersion?: string;
}

/** Shared transport guard; the agent independently validates the same trusted origins. */
export function isMinecraftSoftwareArtifact(
  value: unknown,
): value is MinecraftSoftwareArtifact {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const a = value as Record<string, unknown>;
  if (
    Object.keys(a).some(
      (key) =>
        ![
          "engine",
          "version",
          "url",
          "sha256",
          "bytes",
          "loader",
          "installer",
          "gameVersion",
        ].includes(key),
    ) ||
    typeof a.version !== "string" ||
    !/^[A-Za-z0-9_.+\-]{1,80}$/.test(a.version) ||
    typeof a.url !== "string"
  )
    return false;
  try {
    if (new URL(a.url).href !== a.url) return false;
  } catch {
    return false;
  }
  if (
    a.gameVersion !== undefined &&
    (typeof a.gameVersion !== "string" ||
      !/^[A-Za-z0-9_.+\-]{1,80}$/.test(a.gameVersion))
  )
    return false;
  const pinned =
    typeof a.sha256 === "string" &&
    /^[a-f0-9]{64}$/.test(a.sha256) &&
    Number.isSafeInteger(a.bytes) &&
    Number(a.bytes) > 0 &&
    Number(a.bytes) <= 512 * 1048576;
  if (a.engine === "spongevanilla") return isReviewedSpongeVanillaArtifact(a);
  if (a.engine === "arclight") return isReviewedArclightArtifact(a);
  if (a.engine === "paper" || a.engine === "folia")
    return (
      pinned &&
      (a.engine !== "folia" ||
        (typeof a.gameVersion === "string" &&
          /^\d+$/.test(a.version) &&
          a.url.endsWith(`/folia-${a.gameVersion}-${a.version}.jar`))) &&
      a.url.startsWith(
        `https://fill-data.papermc.io/v1/objects/${a.sha256}/`,
      ) &&
      /^https:\/\/fill-data\.papermc\.io\/v1\/objects\/[a-f0-9]{64}\/[A-Za-z0-9_.+\-]+\.jar$/.test(
        a.url,
      )
    );
  if (a.engine === "fabric")
    return (
      typeof a.loader === "string" &&
      typeof a.installer === "string" &&
      /^[A-Za-z0-9_.+\-]{1,80}$/.test(a.loader) &&
      /^[A-Za-z0-9_.+\-]{1,80}$/.test(a.installer) &&
      /^https:\/\/meta\.fabricmc\.net\/v2\/versions\/loader\/[A-Za-z0-9_.+\-]{1,80}\/[A-Za-z0-9_.+\-]{1,80}\/[A-Za-z0-9_.+\-]{1,80}\/server\/jar$/.test(
        a.url,
      ) &&
      a.url.endsWith(`/${a.loader}/${a.installer}/server/jar`)
    );
  if (!pinned || typeof a.gameVersion !== "string") return false;
  if (a.engine === "quilt")
    return (
      /^\d+\.\d+\.\d+$/.test(a.version) &&
      a.loader === a.version &&
      typeof a.installer === "string" &&
      /^\d+\.\d+\.\d+$/.test(a.installer) &&
      Number(a.bytes) <= 32 * 1048576 &&
      a.url ===
        `https://maven.quiltmc.org/repository/release/org/quiltmc/quilt-installer/${a.installer}/quilt-installer-${a.installer}.jar`
    );
  if (a.engine === "canvas")
    return (
      /^26\.[1-9]\d*(?:\.\d+)?$/.test(a.gameVersion) &&
      /^[1-9]\d{0,8}$/.test(a.version) &&
      a.url ===
        `https://jenkins.canvasmc.io/job/Canvas/${a.version}/artifact/canvas-server/build/libs/canvas-build.${a.version}.jar`
    );
  if (a.engine === "purpur")
    return (
      /^\d+$/.test(a.version) &&
      a.url ===
        `https://api.purpurmc.org/v2/purpur/${a.gameVersion}/${a.version}/download`
    );
  if (a.engine === "forge")
    return (
      a.url ===
      `https://maven.minecraftforge.net/net/minecraftforge/forge/${a.gameVersion}-${a.version}/forge-${a.gameVersion}-${a.version}-installer.jar`
    );
  if (a.engine === "neoforge")
    return (
      /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(a.version) &&
      a.url ===
        `https://maven.neoforged.net/releases/net/neoforged/neoforge/${a.version}/neoforge-${a.version}-installer.jar`
    );
  return (
    a.engine === "spigot" &&
    /^b\d+$/.test(a.version) &&
    a.url ===
      `https://github.com/SpigotMC/BuildTools/releases/download/build/${a.version}/BuildTools.jar`
  );
}
