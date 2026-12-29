/** Paths are relative to the pinned Egg repository root; original bytes are SHA-256 verified. */
export interface EggArtworkImage {
  path: string;
  sha256: string;
}
export interface EggArtwork {
  banner?: EggArtworkImage;
  icon?: EggArtworkImage;
  icons?: EggArtworkVariant[];
  banners?: EggArtworkVariant[];
}
/** Optional gallery choices use stable IDs independent of the Egg version. */
export interface EggArtworkVariant {
  id: string;
  name: string;
  image: EggArtworkImage;
}
export type EggArtworkIcon = EggArtworkVariant;
export interface ArtworkAsset {
  id: string;
  name: string;
  width: number;
  height: number;
}
export interface ArtworkChoice {
  id: string;
  name: string;
  targetKind: string;
  targetKey: string;
  bannerAssetId: string | null;
  iconAssetId: string | null;
  isEnabled: boolean;
  isDefault: boolean;
  sortOrder: number;
  version: number;
}
export interface ServiceArtwork {
  choices: ArtworkChoice[];
  selectedChoiceId: string | null;
  effective: ArtworkChoice | null;
  defaultChoice?: ArtworkChoice | null;
}
