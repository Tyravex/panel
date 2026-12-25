import type { ArtworkLibrary } from "@shared/types";
export function pendingArtworkEggs(library: ArtworkLibrary) {
  return library.eggs.filter((egg) =>
    egg.artwork?.targetKeys.some(
      (key) =>
        !library.choices.some(
          (choice) =>
            choice.targetKind.endsWith("_SOURCE") && choice.targetKey === key,
        ),
    ),
  );
}
