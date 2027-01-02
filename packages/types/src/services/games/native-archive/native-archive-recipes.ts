import multiTheftAuto from "./recipes/multi-theft-auto.json";
import rimworldTogether from "./recipes/rimworld-together.json";
import cloneHero from "./recipes/clone-hero.json";
import powernukkitx from "./recipes/powernukkitx.json";
import lacOnline from "./recipes/lac-online.json";
import nwn from "./recipes/neverwinter-nights-ee.json";
import { validateNWNEnvironment } from "./validation/neverwinter-nights-ee";
import { validateLACOnlineEnvironment } from "./validation/lac-online";
import mcgalaxy from "./recipes/mcgalaxy.json";
import openrct2 from "./recipes/openrct2.json";
import openra from "./recipes/openra.json";
import sauerbraten from "./recipes/sauerbraten.json";
import assaultcube from "./recipes/assaultcube.json";
import ddnet from "./recipes/ddnet.json";
import factorio from "./recipes/factorio.json";
import clusterio from "./recipes/clusterio.json";
import dmp from "./recipes/dmp.json";
import assetto from "./recipes/assetto-server.json";
import nzp from "./recipes/nzp.json";
import soldat from "./recipes/soldat.json";
import srb2 from "./recipes/srb2.json";
import { validateSRB2Environment } from "./validation/srb2";
import { validateSoldatEnvironment } from "./validation/soldat";
import { validateNZPEnvironment } from "./validation/nzp";
import { validateAssettoEnvironment } from "./validation/assetto-server";
import { validateClusterioEnvironment } from "./validation/clusterio";
import kissmp from "./recipes/kissmp.json";
import cuberite from "./recipes/cuberite.json";
import beammp from "./recipes/beammp.json";
import cs2d from "./recipes/cs2d.json";
import gtac from "./recipes/gtac.json";
import mindustry from "./recipes/mindustry.json";
import limbo from "./recipes/limbo.json";
import nanolimbo from "./recipes/nanolimbo.json";
import luanti from "./recipes/luanti.json";
import openmp from "./recipes/openmp.json";
import impostor from "./recipes/impostor.json";
import type {
  EggNetwork,
  EggNetworkPort,
} from "../../../eggs/network/egg-network.types";
import { validateGameVariables, type GameVariable } from "../game-variables";

/** Only reviewed compiled artifacts are executable; neither a catalog nor a user can replace their URL or checksum. */
export interface NativeArchiveRecipe {
  id: string;
  eggKey: string;
  name: string;
  memoryMb: number;
  diskMb: number;
  binary: string;
  directory: string;
  terminal?: boolean;
  /** Selects a pinned, built-in Java runtime; catalogs cannot supply arbitrary images. */
  javaMajor?: 21;
  /** Selects the pinned runtime and, for OpenRA, its reviewed headless source-build image. */
  dotnetMajor?: 10;
  /** Application stdin support is separate from allocating a TTY. */
  consoleInput?: boolean;
  /** Docker init forwards signals and reaps children for reviewed native servers. */
  init?: boolean;
  args: string[];
  ports: EggNetworkPort[];
  variables: GameVariable[];
  stopSignal: "SIGINT" | "SIGTERM";
  /** Fixed application shutdown command; never supplied by a catalog or end user. */
  stopCommand?: "exit" | "stop" | "quit" | "shutdown";
  stopTimeoutSeconds: number;
  readyPattern: string;
  readySaveDirectory?: string;
  upstream: string;
  /** Optional, separately pinned assets for a reviewed multi-package server. */
  supportArtifact?: NativeArchiveRecipe["artifact"];
  /** Optional third pinned vendor configuration package, reviewed only for MTA. */
  configurationArtifact?: NativeArchiveRecipe["artifact"];
  artifact: {
    url: string;
    sha256: string;
    /** Reviewed Java entrypoint, pinned alongside the artifact digest. */
    mainClass?:
      | "com.loohp.limbo.Limbo"
      | "ua.nanit.limbo.NanoLimbo"
      | "org.powernukkitx.JarStart";
    bytes: number;
    format:
      | "tar.bz2"
      | "tar.xz"
      | "tar.gz"
      | "zip"
      | "elf"
      | "jar"
      | "embedded-source";
    maxEntries: number;
    maxUnpackedBytes: number;
  };
}
export interface ServiceNativeArchiveProject {
  kind: "native-game";
  recipeId: string;
  hostPort: number;
  hostIp?: string;
  /** Administrator-owned address advertised to clients; separate from a wildcard Docker bind. */
  advertisedIp?: string;
  subdirectory: ".";
}
export const NATIVE_ARCHIVE_RECIPES: readonly NativeArchiveRecipe[] = [
  assaultcube as NativeArchiveRecipe,
  sauerbraten as NativeArchiveRecipe,
  cloneHero as NativeArchiveRecipe,
  powernukkitx as NativeArchiveRecipe,
  openra as NativeArchiveRecipe,
  openrct2 as NativeArchiveRecipe,
  mcgalaxy as NativeArchiveRecipe,
  lacOnline as NativeArchiveRecipe,
  nwn as NativeArchiveRecipe,
  rimworldTogether as NativeArchiveRecipe,
  multiTheftAuto as NativeArchiveRecipe,
  ddnet as NativeArchiveRecipe,
  factorio as NativeArchiveRecipe,
  clusterio as NativeArchiveRecipe,
  dmp as NativeArchiveRecipe,
  assetto as NativeArchiveRecipe,
  nzp as NativeArchiveRecipe,
  soldat as NativeArchiveRecipe,
  srb2 as NativeArchiveRecipe,
  kissmp as NativeArchiveRecipe,
  cuberite as NativeArchiveRecipe,
  beammp as NativeArchiveRecipe,
  cs2d as NativeArchiveRecipe,
  gtac as NativeArchiveRecipe,
  mindustry as NativeArchiveRecipe,
  limbo as NativeArchiveRecipe,
  nanolimbo as NativeArchiveRecipe,
  impostor as NativeArchiveRecipe,
  openmp as NativeArchiveRecipe,
  luanti as NativeArchiveRecipe,
];
export const nativeArchiveRecipe = (key?: string | null) =>
  NATIVE_ARCHIVE_RECIPES.find((recipe) => recipe.eggKey === key);
export function nativeArchiveEnvironment(
  recipe: NativeArchiveRecipe,
  values: Record<string, string>,
) {
  const result = validateGameVariables(
    recipe.variables,
    values,
    "NATIVE_GAME_CONFIGURATION_INVALID",
  );
  if (
    recipe.id === "assaultcube" &&
    ((result.SERVER_KEY !== "" && !/^[0-9a-f]{64}$/.test(result.SERVER_KEY)) ||
      (result.LAN_ONLY === "false" && !result.SERVER_KEY))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "factorio" &&
    result.LAN_ONLY === "false" &&
    (!result.FACTORIO_USERNAME || !result.FACTORIO_TOKEN)
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "beammp" &&
    ((result.AUTH_KEY !== "" &&
      !/^[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/.test(
        result.AUTH_KEY,
      )) ||
      (result.LAN_ONLY === "false" && !result.AUTH_KEY))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "cs2d" && /[\x00-\x1f\x7f";\\]/.test(result.SERVER_NAME))
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "luanti" &&
    (/[\x00-\x1f\x7f\u0085\u2028\u2029]/.test(result.SERVER_NAME) ||
      result.SERVER_NAME.includes('"""') ||
      result.SERVER_NAME.trim() === "{")
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "sauerbraten" &&
    (!result.SERVER_NAME ||
      /[\x00-\x1f\x7f\u0085\u2028\u2029^"$@;\[\]()]/.test(result.SERVER_NAME) ||
      (result.ADMIN_PASSWORD !== "" &&
        !/^[A-Za-z0-9._~+/-]{16,64}$/.test(result.ADMIN_PASSWORD)))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "mindustry" && /[\x00-\x1f\x7f,]/.test(result.SERVER_NAME))
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "rimworld-together" &&
    (!result.SERVER_NAME.trim() ||
      new TextEncoder().encode(result.JOIN_PASSWORD).length < 12)
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "multi-theft-auto" && !result.SERVER_NAME.trim())
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "clone-hero" && !result.SERVER_NAME.trim())
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "powernukkitx" &&
    (result.ACCEPT_LICENSE !== "true" || !result.SERVER_NAME.trim())
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "openra" &&
    (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(result.SERVER_NAME) ||
      (result.JOIN_PASSWORD !== "" &&
        !/^[A-Za-z0-9._~+/-]{12,64}$/.test(result.JOIN_PASSWORD)))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "openrct2" &&
    (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(result.SERVER_NAME) ||
      (result.JOIN_PASSWORD !== "" &&
        !/^[A-Za-z0-9._~+/-]{12,64}$/.test(result.JOIN_PASSWORD)))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "mcgalaxy" &&
    (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,47}$/.test(result.SERVER_NAME) ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(result.WORLD_NAME))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "lac-online") validateLACOnlineEnvironment(result);
  if (recipe.id === "neverwinter-nights-ee") validateNWNEnvironment(result);
  if (recipe.id === "clusterio") validateClusterioEnvironment(result);
  if (
    recipe.id === "dmp" &&
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(result.SERVER_NAME)
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "assetto-server") validateAssettoEnvironment(result);
  if (recipe.id === "nzp") validateNZPEnvironment(result);
  if (recipe.id === "soldat") validateSoldatEnvironment(result);
  if (recipe.id === "srb2") validateSRB2Environment(result);
  return result;
}
export function nativeArchiveNetwork(recipe: NativeArchiveRecipe): EggNetwork {
  return {
    mode: "required",
    portMapping: "identity",
    ports: recipe.ports.map((port) => ({ ...port })),
    // Sparse query groups such as MTA +123 need a bounded primary allocation.
    ...(Math.max(...recipe.ports.map((port) => port.hostOffset)) > 16
      ? {
          primaryPortRange: {
            minimum: 1024,
            maximum:
              65535 - Math.max(...recipe.ports.map((port) => port.hostOffset)),
          },
        }
      : {}),
    dns: { mode: "address" },
  };
}
