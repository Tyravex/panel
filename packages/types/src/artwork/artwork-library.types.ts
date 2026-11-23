import type { ArtworkAsset, ArtworkChoice } from "./artwork.types";
export interface ArtworkLibrary {
  assets: ArtworkAsset[];
  choices: ArtworkChoice[];
  categories: { id: string; name: string; key?: string }[];
  eggs: {
    id: string;
    name: string;
    key: string;
    repositoryId: string;
    repositoryName?: string;
    version: string;
    categoryKey?: string;
    defaultProfile?: string | null;
    artwork?: { targetKeys: string[]; canImport: boolean };
    profiles: { id: string; name: string }[];
  }[];
  services: {
    id: string;
    name: string;
    categoryId?: string;
    eggId?: string | null;
    profileId?: string | null;
    artworkChoiceId?: string | null;
  }[];
}
