import type { ArtworkChoice, ServiceArtwork } from '@shared/types';

/** Assignment keys can contain Egg versions and repository identities, unrelated to image viewing. */
const publicChoice = (choice: ArtworkChoice): ArtworkChoice => ({
  id: choice.id,
  name: choice.name,
  targetKind: choice.targetKind,
  targetKey: '',
  bannerAssetId: choice.bannerAssetId,
  iconAssetId: choice.iconAssetId,
  isEnabled: choice.isEnabled,
  isDefault: choice.isDefault,
  sortOrder: choice.sortOrder,
  version: choice.version,
});

export function userServiceArtwork(artwork: ServiceArtwork): ServiceArtwork {
  return {
    choices: artwork.choices.map(publicChoice),
    selectedChoiceId: artwork.selectedChoiceId,
    effective: artwork.effective ? publicChoice(artwork.effective) : null,
    defaultChoice: artwork.defaultChoice
      ? publicChoice(artwork.defaultChoice)
      : null,
  };
}
