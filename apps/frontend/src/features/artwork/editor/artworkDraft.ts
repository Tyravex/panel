import {
  artworkTargetKey,
  resolveServiceArtwork,
  serviceArtworkTargets,
  artworkMatchesTargets,
} from "@shared/types";
import type { ArtworkChoice, ArtworkLibrary } from "@shared/types";
import { targetDetails } from "../assignments/artworkTargets";
export interface ArtworkDraft {
  name: string;
  targetKind: string;
  referenceId: string;
  profileId: string;
  bannerAssetId: string | null;
  iconAssetId: string | null;
  isEnabled: boolean;
  isDefault: boolean;
  sortOrder: number;
}
export function initialArtworkDraft(
  library: ArtworkLibrary,
  choice?: ArtworkChoice,
  eggId?: string,
  source?: ArtworkChoice,
): ArtworkDraft {
  const initial = choice ?? source;
  const target = initial ? targetDetails(initial, library) : null;
  return {
    name: initial?.name ?? "",
    targetKind: target?.kind ?? "EGG",
    referenceId: target?.referenceId || eggId || "",
    profileId: target?.profileId ?? "",
    bannerAssetId: initial?.bannerAssetId ?? null,
    iconAssetId: initial?.iconAssetId ?? null,
    isEnabled: initial?.isEnabled ?? true,
    isDefault: initial?.isDefault ?? false,
    sortOrder: initial?.sortOrder ?? 0,
  };
}
export function draftPreview(
  library: ArtworkLibrary,
  draft: ArtworkDraft,
  originalId?: string,
) {
  const service =
    draft.targetKind === "SERVICE"
      ? library.services.find((item) => item.id === draft.referenceId)
      : undefined;
  const egg = library.eggs.find(
    (item) => item.id === (service?.eggId ?? draft.referenceId),
  );
  const category =
    library.categories.find(
      (item) => item.id === (service?.categoryId ?? draft.referenceId),
    ) ??
    (egg?.categoryKey
      ? library.categories.find((item) => item.key === egg.categoryKey)
      : undefined);
  const context = {
    id: service?.id ?? "__artwork_preview__",
    categoryId: category?.id ?? "",
    egg: egg
      ? {
          ...egg,
          manifest: { catalog: { defaultProfile: egg.defaultProfile } },
        }
      : null,
    eggConfiguration: {
      profileId:
        draft.targetKind === "PROFILE"
          ? draft.profileId
          : (service?.profileId ?? null),
    },
  };
  const targetKey =
    ["EGG", "PROFILE"].includes(draft.targetKind) && egg
      ? artworkTargetKey(
          egg.repositoryId,
          egg.key,
          draft.targetKind === "PROFILE" ? draft.profileId : undefined,
        )
      : draft.referenceId;
  const candidate: ArtworkChoice = {
    ...draft,
    id: "__draft__",
    targetKey,
    version: 1,
    isEnabled: true,
  };
  const targets = serviceArtworkTargets(context);
  const choices = library.choices.filter(
    (choice) =>
      choice.id !== originalId &&
      artworkMatchesTargets(choice, targets),
  );
  const effective = resolveServiceArtwork(
    [...choices, candidate],
    candidate.id,
  ).effective;
  const layers = [
    candidate,
    ...resolveServiceArtwork(choices, null).choices.filter(
      (choice) => choice.isDefault,
    ),
    ...resolveServiceArtwork(choices, null).choices,
  ];
  return {
    effective,
    name:
      service?.name ??
      (draft.targetKind === "CATEGORY"
        ? category?.name
        : draft.targetKind === "PROFILE"
          ? egg?.profiles.find((profile) => profile.id === draft.profileId)
              ?.name
          : egg?.name) ??
      draft.name,
    category: category?.name ?? egg?.name ?? "",
    categoryKey: category?.key ?? egg?.categoryKey,
    eggKey: egg?.key,
    bannerSource: layers.find(
      (choice) =>
        choice.bannerAssetId &&
        choice.bannerAssetId === effective?.bannerAssetId,
    ),
    iconSource: layers.find(
      (choice) =>
        choice.iconAssetId && choice.iconAssetId === effective?.iconAssetId,
    ),
  };
}
