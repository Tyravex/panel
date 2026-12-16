import type { ArtworkChoice } from "./artwork.types";
export const artworkTargetKey = (
  repositoryId: string,
  key: string,
  profileId?: string,
) =>
  JSON.stringify(
    profileId ? [repositoryId, key, profileId] : [repositoryId, key],
  );
export const sourceArtworkTargetKey = (
  repositoryId: string,
  key: string,
  version: string,
  profileId?: string,
) =>
  JSON.stringify(
    profileId
      ? [repositoryId, key, version, profileId]
      : [repositoryId, key, version],
  );
interface ServiceTarget {
  id: string;
  categoryId: string;
  egg?: {
    repositoryId: string;
    key: string;
    version?: string;
    manifest?: unknown;
  } | null;
  eggConfiguration?: { profileId: string | null } | null;
}
export function serviceArtworkTargets(service: ServiceTarget) {
  const egg = service.egg;
  const catalog = (
    egg?.manifest as { catalog?: { defaultProfile?: unknown } } | null
  )?.catalog;
  const profile =
    service.eggConfiguration?.profileId ||
    (typeof catalog?.defaultProfile === "string"
      ? catalog.defaultProfile
      : undefined);
  return [
    { targetKind: "SERVICE", targetKey: service.id },
    ...(egg && profile
      ? [
          {
            targetKind: "PROFILE",
            targetKey: artworkTargetKey(egg.repositoryId, egg.key, profile),
          },
          ...(egg.version
            ? [
                {
                  targetKind: "PROFILE_SOURCE",
                  targetKey: sourceArtworkTargetKey(
                    egg.repositoryId,
                    egg.key,
                    egg.version,
                    profile,
                  ),
                },
              ]
            : []),
        ]
      : []),
    ...(egg
      ? [
          {
            targetKind: "EGG",
            targetKey: artworkTargetKey(egg.repositoryId, egg.key),
          },
          ...(egg.version
            ? [
                {
                  targetKind: "EGG_SOURCE",
                  targetKey: sourceArtworkTargetKey(
                    egg.repositoryId,
                    egg.key,
                    egg.version,
                  ),
                },
              ]
            : []),
        ]
      : []),
    { targetKind: "CATEGORY", targetKey: service.categoryId },
  ];
}
export function resolveServiceArtwork<T extends ArtworkChoice>(
  input: T[],
  selectedChoiceId: string | null,
) {
  const priority = [
    "SERVICE",
    "PROFILE",
    "PROFILE_SOURCE",
    "EGG",
    "EGG_SOURCE",
    "CATEGORY",
  ];
  const choices = [...input]
    .filter((choice) => choice.isEnabled)
    .sort(
      (a, b) =>
        priority.indexOf(a.targetKind) - priority.indexOf(b.targetKind) ||
        Number(b.isDefault) - Number(a.isDefault) ||
        a.sortOrder - b.sortOrder ||
        compareSourceVersions(a, b) ||
        a.id.localeCompare(b.id),
    );
  const defaults = choices.filter((choice) => choice.isDefault);
  const defaultChoice = defaults[0] ?? choices[0] ?? null;
  const selected =
    choices.find((choice) => choice.id === selectedChoiceId) ?? defaultChoice;
  // Resolve banner and icon independently; an icon-only choice should still inherit a usable banner.
  const layers = selected ? [selected, ...defaults, ...choices] : [];
  const compose = (base: T | null) =>
    base
      ? {
          ...base,
          bannerAssetId:
            [base, ...layers].find((choice) => choice.bannerAssetId)
              ?.bannerAssetId ?? null,
          iconAssetId:
            [base, ...layers].find((choice) => choice.iconAssetId)
              ?.iconAssetId ?? null,
        }
      : null;
  return {
    choices,
    selectedChoiceId,
    effective: compose(selected),
    defaultChoice: defaultChoice
      ? {
          ...defaultChoice,
          bannerAssetId:
            [...defaults, ...choices].find((choice) => choice.bannerAssetId)
              ?.bannerAssetId ?? null,
          iconAssetId:
            [...defaults, ...choices].find((choice) => choice.iconAssetId)
              ?.iconAssetId ?? null,
        }
      : null,
  };
}

type ArtworkTarget = { targetKind: string; targetKey: string };
export function artworkMatchesTargets(
  choice: ArtworkTarget,
  targets: ArtworkTarget[],
) {
  return targets.some((target) => {
    if (target.targetKind !== choice.targetKind) return false;
    if (!target.targetKind.endsWith("_SOURCE"))
      return target.targetKey === choice.targetKey;
    try {
      const expected = JSON.parse(target.targetKey),
        actual = JSON.parse(choice.targetKey);
      return (
        Array.isArray(expected) &&
        Array.isArray(actual) &&
        actual.length === expected.length &&
        // Match repository, Egg and optional profile across versions; version ordering is handled separately.
        actual[0] === expected[0] &&
        actual[1] === expected[1] &&
        actual[3] === expected[3]
      );
    } catch {
      return false;
    }
  });
}
export function artworkQueryTargets(targets: ArtworkTarget[]) {
  return targets.map((target) => {
    if (!target.targetKind.endsWith("_SOURCE")) return target;
    const identity = JSON.parse(target.targetKey).slice(0, 2);
    return {
      targetKind: target.targetKind,
      targetKey: { startsWith: JSON.stringify(identity).slice(0, -1) + "," },
    };
  });
}
function compareSourceVersions(a: ArtworkTarget, b: ArtworkTarget) {
  if (!a.targetKind.endsWith("_SOURCE") || a.targetKind !== b.targetKind)
    return 0;
  try {
    const av = JSON.parse(a.targetKey)[2],
      bv = JSON.parse(b.targetKey)[2];
    if (typeof av !== "string" || typeof bv !== "string") return 0;
    return bv.localeCompare(av, "en", { numeric: true });
  } catch {
    return 0;
  }
}
