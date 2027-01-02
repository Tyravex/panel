import recipe from "./recipes/spongevanilla.json";
import type { MinecraftSoftwareArtifact } from "./minecraft-engine.types";

/** Only this accepted server distribution is executable; catalog aliases cannot select new code. */
export function spongeVanillaArtifact(): MinecraftSoftwareArtifact {
  return { ...recipe.artifact, engine: "spongevanilla" };
}

export function isReviewedSpongeVanillaArtifact(
  value: Record<string, unknown>,
): boolean {
  return (
    Object.keys(value).length === Object.keys(recipe.artifact).length &&
    Object.entries(recipe.artifact).every(
      ([key, expected]) => value[key] === expected,
    )
  );
}
