import eco from "./recipes/eco.json";
import { validateEcoEnvironment } from "./validation/eco";
import satisfactory from "./recipes/satisfactory.json";
import { validateSatisfactoryEnvironment } from "./validation/satisfactory";
import holdfast from "./recipes/holdfast-naw.json";
import { validateHoldfastEnvironment } from "./validation/holdfast-naw";
import risingWorld from "./recipes/rising-world-unity.json";
import { validateRisingWorldEnvironment } from "./validation/rising-world-unity";
import plainsOfPain from "./recipes/plains-of-pain.json";
import { validatePlainsOfPainEnvironment } from "./validation/plains-of-pain";
import humanitz from "./recipes/humanitz.json";
import { validateHumanitzEnvironment } from "./validation/humanitz";
import renown from "./recipes/renown.json";
import { validateRenownEnvironment } from "./validation/renown";
import mordhau from "./recipes/mordhau.json";
import { validateMordhauEnvironment } from "./validation/mordhau";
import longvinter from "./recipes/longvinter.json";
import { validateLongvinterEnvironment } from "./validation/longvinter";
import nuclearOption from "./recipes/nuclear-option.json";
import { validateNuclearOptionEnvironment } from "./validation/nuclear-option";
import jc3mp from "./recipes/jc3mp.json";
import ohd from "./recipes/operation-harsh-doorstop.json";
import sandstorm from "./recipes/insurgency-sandstorm.json";
import puck from "./recipes/puck.json";
import project_zomboid from "./recipes/project-zomboid.json";
import quake_live from "./recipes/quake-live.json";
import nmrih from "./recipes/no-more-room-in-hell.json";
import left4dead from "./recipes/left-4-dead.json";
import left4dead2 from "./recipes/left-4-dead-2.json";
import garrys_mod from "./recipes/garrys-mod.json";
import necesse from "./recipes/necesse.json";
import rust from "./recipes/rust.json";
import half_life_2_deathmatch from "./recipes/half-life-2-deathmatch.json";
import { validateGameVariables, type GameVariable } from "../game-variables";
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
  profiles?: {
    id: string;
    name: string;
    automation?: "rust-wipe";
    artwork?: import("../../../artwork").EggArtwork;
  }[];
  id: string;
  eggKey: string;
  name: string;
  appId: number;
  /** Compiled host budget for large public depots; never accepted from an Egg or user payload. */
  installTimeoutSeconds?: number;
  /** Reviewed Linux depot branch; never a user-supplied beta or command argument. */
  installBranch?: "linuxbranch";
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
    | "archean"
    | "rust"
    | "necesse"
    | "quake-live"
    | "project-zomboid"
    | "puck"
    | "insurgency-sandstorm"
    | "operation-harsh-doorstop"
    | "jc3mp"
    | "nuclear-option"
    | "longvinter"
    | "mordhau"
    | "renown"
    | "humanitz"
    | "plains-of-pain"
    | "rising-world-unity"
    | "holdfast-naw"
    | "satisfactory"
    | "eco";
  args: string[];
  /** Vendor-supported primary ports; auxiliary offsets still require complete pool coverage. */
  primaryPortRange?: { minimum: number; maximum: number };
  ports: EggNetworkPort[];
  variables: SteamGameVariable[];
  stopCommand?: "quit" | "c_shutdown()" | "stop";
  consoleInput?: boolean;
  terminal?: boolean;
  stopSignal: "SIGINT" | "SIGTERM";
  stopTimeoutSeconds: number;
  readyPattern: string;
  readyProbe?: "a2s" | "rising-world-http" | "eco-http";
  readySaveDirectory?: string;
  upstream: string;
}
export type SteamGameVariable = GameVariable;

export const STEAM_GAME_RECIPES: readonly SteamGameRecipe[] = [
  aapg as SteamGameRecipe,
  jc3mp as SteamGameRecipe,
  nuclearOption as SteamGameRecipe,
  longvinter as SteamGameRecipe,
  mordhau as SteamGameRecipe,
  renown as SteamGameRecipe,
  humanitz as SteamGameRecipe,
  plainsOfPain as SteamGameRecipe,
  risingWorld as SteamGameRecipe,
  holdfast as SteamGameRecipe,
  satisfactory as SteamGameRecipe,
  eco as SteamGameRecipe,
  rust as SteamGameRecipe,
  necesse as SteamGameRecipe,
  nmrih as SteamGameRecipe,
  quake_live as SteamGameRecipe,
  garrys_mod as SteamGameRecipe,
  left4dead2 as SteamGameRecipe,
  left4dead as SteamGameRecipe,
  project_zomboid as SteamGameRecipe,
  puck as SteamGameRecipe,
  sandstorm as SteamGameRecipe,
  ohd as SteamGameRecipe,
  half_life_2_deathmatch as SteamGameRecipe,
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
  const result = validateGameVariables(
    recipe.variables,
    values,
    "STEAM_GAME_CONFIGURATION_INVALID",
  );
  if (
    recipe.id === "necesse" &&
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(result.WORLD_NAME)
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "dont-starve-together" &&
    ((result.LAN_ONLY === "false" && !result.CLUSTER_TOKEN) ||
      (result.CLUSTER_TOKEN !== "" &&
        /[^\x21-\x7e]/.test(result.CLUSTER_TOKEN)))
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  // World identity is a bounded path component; no default administrator credential is installed.
  if (
    recipe.id === "project-zomboid" &&
    (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(result.WORLD_NAME) ||
      new TextEncoder().encode(result.ADMIN_PASSWORD).length < 8)
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "puck" &&
    (!result.SERVER_NAME.trim() ||
      /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(result.SERVER_NAME))
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "insurgency-sandstorm" &&
    (!result.SERVER_NAME.trim() ||
      /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(result.SERVER_NAME))
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  // Unreal reparses argv as text. Quoted names must never contain quotes or flags.
  if (
    recipe.id === "operation-harsh-doorstop" &&
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(result.SERVER_NAME)
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (
    recipe.id === "jc3mp" &&
    (!result.SERVER_NAME.trim() ||
      /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(result.SERVER_NAME) ||
      (result.JOIN_PASSWORD !== "" &&
        !/^[A-Za-z0-9._~+/-]{12,64}$/.test(result.JOIN_PASSWORD)))
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (recipe.id === "nuclear-option") validateNuclearOptionEnvironment(result);
  if (recipe.id === "longvinter") validateLongvinterEnvironment(result);
  if (recipe.id === "mordhau") validateMordhauEnvironment(result);
  if (recipe.id === "renown") validateRenownEnvironment(result);
  if (recipe.id === "humanitz") validateHumanitzEnvironment(result);
  if (recipe.id === "plains-of-pain") validatePlainsOfPainEnvironment(result);
  if (recipe.id === "rising-world-unity")
    validateRisingWorldEnvironment(result);
  if (recipe.id === "holdfast-naw") validateHoldfastEnvironment(result);
  if (recipe.id === "satisfactory") validateSatisfactoryEnvironment(result);
  if (recipe.id === "eco") validateEcoEnvironment(result);
  return result;
}

/** A staging profile needs a newer agent even though its base Rust runtime is unchanged. */
export function steamGameInstallationCapability(
  recipe: SteamGameRecipe,
  profileId?: string | null,
): string {
  if (
    recipe.id === "counter-strike-1-6-vanilla" &&
    recipe.appId === 90 &&
    profileId === "rehlds"
  )
    return "service.steamcmd.counter-strike-1-6.rehlds.v1";
  return recipe.id === "rust" &&
    recipe.appId === 258550 &&
    profileId === "staging"
    ? "service.steamcmd.rust.staging.v1"
    : `service.steamcmd.${recipe.id}.v1`;
}
