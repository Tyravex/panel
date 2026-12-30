import archean from "./recipes/archean.json";
import dont_starve_together from "./recipes/dont-starve-together.json";
import citadel_forged_with_fire from "./recipes/citadel-forged-with-fire.json";
import fistful_of_frags from "./recipes/fistful-of-frags.json";
import arma_reforger from "./recipes/arma-reforger.json";
import counter_strike_source from "./recipes/counter-strike-source.json";
import counter_strike_1_6_vanilla from "./recipes/counter-strike-1-6-vanilla.json";
import palworld from "./recipes/palworld.json";
import barotrauma from "./recipes/barotrauma.json";
import avorion from "./recipes/avorion.json";
import colony_survival from "./recipes/colony-survival.json";
import type {
  EggNetwork,
  EggNetworkPort,
} from "../../../eggs/network/egg-network.types";
import aapg from "./recipes/americas-army-proving-grounds.json";

/** Public recipe metadata is mirrored into the agent at build time, never accepted as executable catalog input. */
export interface SteamGameRecipe {
  id: string;
  eggKey: string;
  name: string;
  appId: number;
  steamMod?: "cstrike";
  memoryMb: number;
  diskMb: number;
  binary: string;
  directory: string;
  libraryDirectories?: string[];
  configuration?:
    | "barotrauma"
    | "craftopia"
    | "arma-reforger"
    | "citadel"
    | "dont-starve-together"
    | "archean";
  args: string[];
  /** Vendor-supported primary ports; auxiliary offsets still require complete pool coverage. */
  primaryPortRange?: { minimum: number; maximum: number };
  ports: EggNetworkPort[];
  variables: SteamGameVariable[];
  stopCommand?: "quit" | "c_shutdown()";
  consoleInput?: boolean;
  terminal?: boolean;
  stopSignal: "SIGINT" | "SIGTERM";
  stopTimeoutSeconds: number;
  readyPattern: string;
  readyProbe?: "a2s";
  readySaveDirectory?: string;
  upstream: string;
}
export interface SteamGameVariable {
  name: string;
  default: string;
  secret: boolean;
  maxBytes: number;
  min?: number;
  max?: number;
  choices?: string[];
}

export const STEAM_GAME_RECIPES: readonly SteamGameRecipe[] = [
  aapg as SteamGameRecipe,
  archean as SteamGameRecipe,
  dont_starve_together as SteamGameRecipe,
  citadel_forged_with_fire as SteamGameRecipe,
  fistful_of_frags as SteamGameRecipe,
  arma_reforger as SteamGameRecipe,
  counter_strike_source as SteamGameRecipe,
  counter_strike_1_6_vanilla as SteamGameRecipe,
  palworld as SteamGameRecipe,
  barotrauma as SteamGameRecipe,
  avorion as SteamGameRecipe,
  colony_survival as SteamGameRecipe,
];
export const steamGameRecipe = (
  eggKey?: string | null,
): SteamGameRecipe | undefined =>
  STEAM_GAME_RECIPES.find((recipe) => recipe.eggKey === eggKey);

/** Identity bindings keep advertised Steam ports equal to the ports reserved by the panel. */
export function steamGameNetwork(recipe: SteamGameRecipe): EggNetwork {
  return {
    mode: "required",
    portMapping: "identity",
    ...(recipe.primaryPortRange
      ? { primaryPortRange: { ...recipe.primaryPortRange } }
      : {}),
    ports: recipe.ports.map((p) => ({ ...p })),
    dns: { mode: "address" },
  };
}

export function steamGameEnvironment(
  recipe: SteamGameRecipe,
  values: Record<string, string>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of recipe.variables) {
    const value = values[field.name] ?? field.default;
    if (
      new TextEncoder().encode(value).length > field.maxBytes ||
      /[\r\n\0]/.test(value) ||
      (field.choices && !field.choices.includes(value)) ||
      (field.min !== undefined &&
        (!/^\d+$/.test(value) || Number(value) < field.min)) ||
      (field.max !== undefined &&
        (!/^\d+$/.test(value) || Number(value) > field.max))
    )
      throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
    result[field.name] = value;
  }
  if (
    Object.keys(values).some(
      (key) => !recipe.variables.some((field) => field.name === key),
    )
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "dont-starve-together" &&
    ((result.LAN_ONLY === "false" && !result.CLUSTER_TOKEN) ||
      (result.CLUSTER_TOKEN !== "" &&
        /[^\x21-\x7e]/.test(result.CLUSTER_TOKEN)))
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  return result;
}
