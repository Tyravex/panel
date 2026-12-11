import {
  copyPluginPresentation,
  isPluginPresentation,
  isPluginCompatibility,
  type NativeMarketplacePlugin,
} from '@shared/types';

type SourceEntry = Omit<
  NativeMarketplacePlugin,
  'publishedVersion' | 'compiledVersion'
> & { version: string };
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
export const NATIVE_SOURCE_REPOSITORY =
  'https://github.com/Tyravex/tyravex-plugins';

export function parseNativePluginCatalog(value: unknown): SourceEntry[] {
  if (
    !record(value) ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.plugins) ||
    value.plugins.length > 100
  )
    throw new Error('Invalid native plugin catalog');
  const ids = new Set<string>();
  return value.plugins.map((entry: unknown) => {
    if (
      !record(entry) ||
      typeof entry.id !== 'string' ||
      !/^tyravex\.[a-z0-9][a-z0-9.-]{0,95}$/.test(entry.id) ||
      ids.has(entry.id) ||
      typeof entry.name !== 'string' ||
      !entry.name.trim() ||
      entry.name.length > 120 ||
      typeof entry.version !== 'string' ||
      !/^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(entry.version) ||
      (entry.compatibility !== undefined &&
        !isPluginCompatibility(entry.compatibility)) ||
      entry.runtime !== 'native' ||
      entry.type !== 'integration' ||
      entry.distribution !== 'source' ||
      entry.repositoryUrl !== NATIVE_SOURCE_REPOSITORY ||
      entry.requiresHostIntegration !== true ||
      typeof entry.path !== 'string' ||
      !/^integrations\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.path) ||
      !Array.isArray(entry.languages) ||
      !entry.languages.length ||
      entry.languages.length > 20 ||
      !entry.languages.every(
        (language: unknown) =>
          typeof language === 'string' &&
          /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(language),
      ) ||
      new Set(entry.languages).size !== entry.languages.length ||
      (entry.description !== undefined &&
        (typeof entry.description !== 'string' ||
          entry.description.length > 1000)) ||
      (entry.presentation !== undefined &&
        !isPluginPresentation(entry.presentation))
    )
      throw new Error('Invalid native plugin entry');
    ids.add(entry.id);
    // Never forward remote claims about locally compiled code or installation state.
    return {
      id: entry.id,
      ...(isPluginCompatibility(entry.compatibility)
        ? { compatibility: { ...entry.compatibility } }
        : {}),
      name: entry.name,
      ...(typeof entry.description === 'string'
        ? { description: entry.description }
        : {}),
      ...(isPluginPresentation(entry.presentation)
        ? { presentation: copyPluginPresentation(entry.presentation) }
        : {}),
      version: entry.version,
      runtime: 'native',
      type: 'integration',
      repositoryUrl: NATIVE_SOURCE_REPOSITORY,
      path: entry.path,
      languages: entry.languages as string[],
    };
  });
}
