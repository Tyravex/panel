import { api } from "@/shared/api/client";
export type {
  ArtworkAsset,
  ArtworkChoice,
  ServiceArtwork,
  ArtworkLibrary,
} from "@shared/types";
export const artworkUrl = (id: string) =>
  `${api.defaults.baseURL}/artwork/assets/${encodeURIComponent(id)}`;
export const serviceArtworkAssetPath = (
  serviceId: string,
  assetId: string,
  admin = false,
) =>
  admin
    ? `/admin/services/${encodeURIComponent(serviceId)}/artwork/assets/${encodeURIComponent(assetId)}`
    : `/artwork/assets/${encodeURIComponent(assetId)}`;
export const serviceArtworkAssetUrl = (
  serviceId: string,
  assetId: string,
  admin = false,
) =>
  `${api.defaults.baseURL}${serviceArtworkAssetPath(serviceId, assetId, admin)}`;
