export type {
  EggArtworkImage,
  EggArtworkVariant,
  EggArtworkIcon,
  EggArtwork,
  ArtworkAsset,
  ArtworkChoice,
  ServiceArtwork,
} from "./artwork.types";
export type { ArtworkLibrary } from "./artwork-library.types";
export {
  artworkTargetKey,
  sourceArtworkTargetKey,
  serviceArtworkTargets,
  resolveServiceArtwork,
  artworkMatchesTargets,
  artworkQueryTargets,
} from "./artwork-resolution";
