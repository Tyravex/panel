import type { EggCatalogOptions, EggManifest } from '@shared/types';

export function selectedProfile(catalog: EggCatalogOptions | null | undefined, id: string) {
  return catalog?.profiles.find((profile) => profile.id === (id || catalog.defaultProfile));
}

export function profileProject(catalog: EggCatalogOptions, id: string) {
  const application = selectedProfile(catalog, id)?.application;
  return application ? {
    projectRepositoryUrl: application.repositoryUrl,
    projectRef: application.reference,
    projectSubdirectory: application.subdirectory,
  } : undefined;
}

export function profileVariables(manifest: EggManifest | undefined, id?: string | null) {
  return selectedProfile(manifest?.catalog, id ?? '')?.variables ?? manifest?.variables ?? [];
}
