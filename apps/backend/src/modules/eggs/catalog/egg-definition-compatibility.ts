import type { EggManifest, ServiceEggSelection } from '@shared/types';
import {
  resolveEggSelection,
  resolveEggVariables,
} from './egg-catalog-options';

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
function recipe(manifest: EggManifest, selection: ServiceEggSelection) {
  const resolved = resolveEggSelection(manifest, selection);
  const profile = manifest.catalog?.profiles.find(
    (p) => p.id === (selection.profileId ?? manifest.catalog?.defaultProfile),
  );
  const application = profile?.application;
  return {
    category: manifest.category,
    runtime: manifest.runtime,
    image: resolved.image,
    startup: profile?.startup ?? manifest.catalog?.startup,
    install: profile?.install ?? manifest.catalog?.install,
    workingDirectory: manifest.catalog?.workingDirectory,
    gameRecipe: manifest.catalog?.gameRecipe,
    automation: profile?.automation,
    network: manifest.network,
    minecraft: manifest.catalog?.minecraft,
    variables: [...resolveEggVariables(manifest, selection.profileId)].sort(
      (a, b) => a.name.localeCompare(b.name),
    ),
    application: application && {
      repositoryUrl: application.repositoryUrl,
      reference: application.reference,
      subdirectory: application.subdirectory,
    },
  };
}

/** Metadata may advance independently; executable recipes remain explicitly approved. */
export function compatibleEggDefinition(
  previous: EggManifest,
  next: EggManifest,
  selection: ServiceEggSelection,
) {
  try {
    return (
      previous.id === next.id &&
      canonical(recipe(previous, selection)) ===
        canonical(recipe(next, selection))
    );
  } catch {
    return false;
  }
}
