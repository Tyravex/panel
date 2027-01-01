import recipe from "./recipes/arclight.json";
import type { EggProfile } from "../../eggs/egg-catalog.types";
import type { MinecraftSoftwareArtifact } from "./minecraft-engine.types";

/** Reviewed loader variants share one Egg, but never silently exchange mod ecosystems. */
export const ARCLIGHT_DEFAULT_PROFILE = recipe.defaultProfile;
export const ARCLIGHT_PROFILE_OPTIONS = Object.freeze(
  recipe.profiles.map((profile) =>
    Object.freeze({
      id: profile.id,
      name: profile.name,
      loaderVersion: profile.loaderVersion,
      engineVersion: profile.artifact.version,
    }),
  ),
);

export function arclightCatalogProfiles(): EggProfile[] {
  return recipe.profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    runtimeVersion: "21",
    startup: { mode: "java-jar", entrypoint: "server.jar" },
  }));
}

/** Return a fresh immutable-build snapshot; callers cannot mutate the compiled catalog. */
export function arclightArtifact(
  profileId = ARCLIGHT_DEFAULT_PROFILE,
): MinecraftSoftwareArtifact | null {
  const profile = recipe.profiles.find((item) => item.id === profileId);
  return profile ? { ...profile.artifact, engine: "arclight" } : null;
}

export function isReviewedArclightArtifact(
  value: Record<string, unknown>,
): boolean {
  return recipe.profiles.some((profile) => {
    const expected = profile.artifact;
    return (
      Object.keys(value).length === Object.keys(expected).length &&
      Object.entries(expected).every(([key, item]) => value[key] === item)
    );
  });
}
