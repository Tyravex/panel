import { Injectable } from '@nestjs/common';
import { copyPluginPresentation, isPluginPresentation } from '@shared/types';
import { NATIVE_PLUGIN_DEFINITIONS } from '../../functional/native-plugin-registry';
import type {
  NativeMarketplaceCatalog,
  NativeMarketplacePlugin,
} from '@shared/types';
import {
  fetchOfficialRegistryJson,
  OFFICIAL_NATIVE_REGISTRY_URL,
} from '../official-registry.http';
import {
  NATIVE_SOURCE_REPOSITORY,
  parseNativePluginCatalog,
} from './native-plugin-catalog.validation';

const compiledPlugins: readonly NativeMarketplacePlugin[] =
  NATIVE_PLUGIN_DEFINITIONS.map(({ manifest }) => ({
    id: manifest.id,
    compatibility: { ...manifest.compatibility },
    name: manifest.name ?? manifest.id,
    ...(manifest.description !== undefined
      ? { description: manifest.description }
      : {}),
    ...(isPluginPresentation(manifest.presentation)
      ? { presentation: copyPluginPresentation(manifest.presentation) }
      : {}),
    runtime: 'native',
    type: 'integration',
    repositoryUrl: NATIVE_SOURCE_REPOSITORY,
    path: `integrations/${manifest.id.slice(manifest.id.indexOf('.') + 1)}`,
    languages: [...manifest.translations.languages],
    publishedVersion: null,
    compiledVersion: manifest.version,
  }));

@Injectable()
export class NativePluginCatalogService {
  private cached: NativeMarketplaceCatalog | null = null;
  private expiresAt = 0;
  private inFlight: Promise<NativeMarketplaceCatalog> | null = null;

  async getCatalog(refresh = false): Promise<NativeMarketplaceCatalog> {
    if (!refresh && this.cached && Date.now() < this.expiresAt)
      return this.cached;
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.fetchCatalog();
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = null;
    }
  }

  private async fetchCatalog(): Promise<NativeMarketplaceCatalog> {
    let catalog: NativeMarketplaceCatalog;
    try {
      const entries = parseNativePluginCatalog(
        await fetchOfficialRegistryJson(OFFICIAL_NATIVE_REGISTRY_URL),
      );
      const plugins: NativeMarketplacePlugin[] = entries.map(
        ({ version, ...entry }) => {
          const compiled = compiledPlugins.find(
            (plugin) => plugin.id === entry.id,
          );
          return {
            ...entry,
            ...(compiled
              ? {
                  compatibility: compiled.compatibility,
                  name: compiled.name,
                  description: compiled.description,
                  presentation: compiled.presentation,
                }
              : {}),
            publishedVersion: version,
            compiledVersion: compiled?.compiledVersion ?? null,
          };
        },
      );
      for (const compiled of compiledPlugins)
        if (!plugins.some((entry) => entry.id === compiled.id))
          plugins.push({ ...compiled });
      catalog = { status: 'AVAILABLE', plugins };
    } catch {
      // Preserve access to bundled administration, but do not claim stale data is published.
      catalog = {
        status: 'UNAVAILABLE',
        plugins: compiledPlugins.map((plugin) => ({ ...plugin })),
      };
    }
    this.cached = catalog;
    this.expiresAt =
      Date.now() + (catalog.status === 'AVAILABLE' ? 15 * 60_000 : 30_000);
    return catalog;
  }
}
