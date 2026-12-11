import {
  copyPluginPresentation,
  isPluginPresentation,
  isPluginCompatibility,
  isPluginDisplayText,
  type MarketplacePlugin,
  type PluginPresentation,
  type PluginPresentationText,
  type PluginCompatibility,
} from '@shared/types';
import { readPresentationManifest } from './plugin-presentation-reader';
import { nativePluginDefinition } from '../functional/native-plugin-registry';
import { supportsNativePluginVersion } from '../functional/native-plugin-version';
import { validateLanguagePluginManifest } from '../languages/language-plugin-manifest';
import { validateThemePluginManifest } from '@/modules/themes/plugin/theme-plugin-manifest';

interface PluginMetadataIdentity {
  id: string;
  type: string;
  version: string;
  status: string;
  storagePath: string;
  updatedAt: Date;
}
export interface PluginDisplayMetadata extends PluginPresentationText {
  presentation?: PluginPresentation;
  compatibility?: PluginCompatibility;
}
interface LoadedPresentation {
  compatibility?: PluginCompatibility;
  own?: PluginDisplayMetadata;
  legacy?: PluginDisplayMetadata;
}
interface CachedPresentation {
  value: LoadedPresentation | undefined;
  expiresAt: number;
}
const MAX_CACHE = 128;
const MAX_READS = 8;
const READ_DEADLINE_MS = 800;
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const localized = (
  presentation: PluginPresentation,
): PluginDisplayMetadata => ({
  ...presentation.locales.en,
  presentation: copyPluginPresentation(presentation),
});
const copy = (value: PluginDisplayMetadata): PluginDisplayMetadata => ({
  name: value.name,
  description: value.description,
  ...(value.compatibility ? { compatibility: { ...value.compatibility } } : {}),
  ...(value.presentation
    ? { presentation: copyPluginPresentation(value.presentation) }
    : {}),
});

/** Presentation is optional and cannot change installation state or execute plugin code. */
export class PluginPresentationProvider {
  private readonly cache = new Map<string, CachedPresentation>();
  // Keep physical reads reserved until settled, even if an HTTP caller reaches its deadline.
  private readonly pending = new Map<
    string,
    Promise<LoadedPresentation | undefined>
  >();
  constructor(
    private readonly readManifest: (
      path: string,
    ) => Promise<unknown> = readPresentationManifest,
    private readonly now: () => number = Date.now,
    private readonly cachedCatalog?: (
      plugin: PluginMetadataIdentity,
    ) => MarketplacePlugin | undefined,
  ) {}

  async get(
    plugin: PluginMetadataIdentity,
  ): Promise<PluginPresentation | undefined> {
    return (await this.getMetadata(plugin))?.presentation;
  }

  async getMetadata(
    plugin: PluginMetadataIdentity,
  ): Promise<PluginDisplayMetadata | undefined> {
    const native = nativePluginDefinition(plugin.id)?.manifest;
    if (
      native &&
      plugin.type === 'INTEGRATION' &&
      plugin.storagePath === `native/${native.id}` &&
      supportsNativePluginVersion(native, plugin.version) &&
      isPluginPresentation(native.presentation)
    )
      return {
        ...localized(native.presentation),
        compatibility: { ...native.compatibility },
      };
    if (
      !['INSTALLED', 'DISABLED'].includes(plugin.status) ||
      !['LANGUAGE', 'THEME'].includes(plugin.type) ||
      typeof plugin.storagePath !== 'string' ||
      !plugin.storagePath ||
      !(plugin.updatedAt instanceof Date) ||
      !Number.isFinite(plugin.updatedAt.getTime())
    )
      return undefined;
    const key = JSON.stringify([
      plugin.id,
      plugin.type,
      plugin.version,
      plugin.storagePath,
      plugin.updatedAt.toISOString(),
    ]);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > this.now())
      return this.resolve(cached.value, plugin);
    if (cached) this.cache.delete(key);
    let work = this.pending.get(key);
    if (!work) {
      if (this.pending.size >= MAX_READS) return undefined;
      work = this.load(plugin)
        .then((value) => {
          if (this.cache.size >= MAX_CACHE)
            this.cache.delete(this.cache.keys().next().value!);
          this.cache.set(key, {
            value,
            expiresAt: this.now() + (value ? 5 * 60_000 : 30_000),
          });
          return value;
        })
        .finally(() => {
          this.pending.delete(key);
        });
      this.pending.set(key, work);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const value = await Promise.race([
        work,
        new Promise<undefined>((resolve) => {
          timer = setTimeout(() => resolve(undefined), READ_DEADLINE_MS);
        }),
      ]);
      return this.resolve(value, plugin);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async load(
    plugin: PluginMetadataIdentity,
  ): Promise<LoadedPresentation | undefined> {
    try {
      const manifest = await this.readManifest(plugin.storagePath);
      if (
        !record(manifest) ||
        manifest.id !== plugin.id ||
        manifest.version !== plugin.version ||
        manifest.type !== plugin.type.toLowerCase() ||
        !(plugin.type === 'LANGUAGE'
          ? validateLanguagePluginManifest(manifest)
          : validateThemePluginManifest(manifest))
      )
        return undefined;
      const compatibility = isPluginCompatibility(manifest.compatibility)
        ? { ...manifest.compatibility }
        : undefined;
      if (manifest.presentation !== undefined)
        return isPluginPresentation(manifest.presentation)
          ? { own: localized(manifest.presentation), compatibility }
          : undefined;
      if (manifest.name !== undefined || manifest.description !== undefined) {
        if (
          (manifest.name !== undefined &&
            !isPluginDisplayText(manifest.name, 120)) ||
          (manifest.description !== undefined &&
            !isPluginDisplayText(manifest.description, 1000, true))
        )
          return undefined;
        if (typeof manifest.name === 'string')
          return {
            compatibility,
            own: {
              name: manifest.name.trim(),
              description:
                typeof manifest.description === 'string'
                  ? manifest.description.trim()
                  : '',
            },
          };
      }
      const name =
        plugin.type === 'LANGUAGE' &&
        record(manifest.language) &&
        isPluginDisplayText(manifest.language.name, 120)
          ? manifest.language.name.trim()
          : undefined;
      return {
        compatibility,
        ...(name
          ? {
              legacy: {
                name,
                description:
                  typeof manifest.description === 'string'
                    ? manifest.description.trim()
                    : '',
              },
            }
          : {}),
      };
    } catch {
      // Missing, malformed or unsafe packages must not disclose filesystem details or break the list.
      return undefined;
    }
  }

  private resolve(
    loaded: LoadedPresentation | undefined,
    plugin: PluginMetadataIdentity,
  ): PluginDisplayMetadata | undefined {
    if (!loaded) return undefined;
    const finish = (
      metadata: PluginDisplayMetadata,
    ): PluginDisplayMetadata => ({
      ...metadata,
      ...(loaded.compatibility
        ? { compatibility: { ...loaded.compatibility } }
        : {}),
    });
    if (loaded.own) return finish(copy(loaded.own));
    // Only consult already validated official data. Never fetch or reuse another installed version.
    const catalog = this.cachedCatalog?.(plugin);
    if (
      catalog?.id === plugin.id &&
      catalog.version === plugin.version &&
      catalog.type.toUpperCase() === plugin.type
    ) {
      if (isPluginPresentation(catalog.presentation))
        return finish(localized(catalog.presentation));
      if (
        catalog.presentation === undefined &&
        isPluginDisplayText(catalog.name, 120) &&
        isPluginDisplayText(catalog.description, 1000, true)
      )
        return finish({
          name: catalog.name.trim(),
          description: catalog.description.trim(),
        });
    }
    return loaded.legacy
      ? finish(copy(loaded.legacy))
      : loaded.compatibility
        ? finish({ name: plugin.id, description: '' })
        : undefined;
  }
}
