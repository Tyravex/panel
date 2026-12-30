import assaultcube from "./recipes/assaultcube.json";
import ddnet from "./recipes/ddnet.json";
import factorio from "./recipes/factorio.json";
import kissmp from "./recipes/kissmp.json";
import cuberite from "./recipes/cuberite.json";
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
  /** Docker init forwards signals and reaps children for reviewed native servers. */
  init?: boolean;
  args: string[];
  ports: EggNetworkPort[];
  variables: GameVariable[];
  stopSignal: "SIGINT" | "SIGTERM";
  stopTimeoutSeconds: number;
  readyPattern: string;
  readySaveDirectory?: string;
  upstream: string;
  artifact: {
    url: string;
    sha256: string;
    bytes: number;
    format: "tar.bz2" | "tar.xz" | "tar.gz" | "zip";
    maxEntries: number;
    maxUnpackedBytes: number;
  };
}
export interface ServiceNativeArchiveProject {
  kind: "native-game";
  recipeId: string;
  hostPort: number;
  hostIp?: string;
  subdirectory: ".";
}
export const NATIVE_ARCHIVE_RECIPES: readonly NativeArchiveRecipe[] = [
  assaultcube as NativeArchiveRecipe,
  ddnet as NativeArchiveRecipe,
  factorio as NativeArchiveRecipe,
  kissmp as NativeArchiveRecipe,
  cuberite as NativeArchiveRecipe,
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
  return result;
}
export function nativeArchiveNetwork(recipe: NativeArchiveRecipe): EggNetwork {
  return {
    mode: "required",
    portMapping: "identity",
    ports: recipe.ports.map((port) => ({ ...port })),
    dns: { mode: "address" },
  };
}
