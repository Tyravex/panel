import { api } from "@/shared/api/client";
export type {
  ArtworkAsset,
  ArtworkChoice,
  ServiceArtwork,
  ArtworkLibrary,
} from "@shared/types";
export const artworkUrl = (id: string) =>
  `${api.defaults.baseURL}/artwork/assets/${encodeURIComponent(id)}`;
