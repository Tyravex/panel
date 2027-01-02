import type { EggRepositoryPreview } from '@shared/types';
import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { record } from './egg-catalog-options';
import { TYRAVEX_EGGS_INDEX, eggDigest } from './egg-source';
import { adaptRepositoryEgg } from './egg-repository.adapter';
import { nativeArchiveRecipe, steamGameRecipe } from '@shared/types';
import { readEggMinimumPanelVersion } from './egg-panel-compatibility';

/** Discover v2 entries without presenting declarative recipes as executable installers. */
export async function previewOfficialV2(
  repositoryUrl: string,
  pinnedUrl: string,
  remote: RemoteJsonService,
): Promise<{
  entries: EggRepositoryPreview['entries'];
  warnings: string[];
}> {
  if (repositoryUrl !== TYRAVEX_EGGS_INDEX)
    return { entries: [], warnings: [] };
  if (
    !/^https:\/\/raw\.githubusercontent\.com\/Tyravex\/tyravex-eggs\/[a-f0-9]{40}\/registry\.json$/.test(
      pinnedUrl,
    )
  )
    return { entries: [], warnings: ['EGG_V2_CATALOG_UNAVAILABLE'] };
  try {
    const url = new URL('registry.v2.json', pinnedUrl);
    const index = await remote.getJson(url.href);
    if (
      !record(index) ||
      index.schemaVersion !== 2 ||
      !Array.isArray(index.eggs) ||
      index.eggs.length > 50
    )
      throw new Error('Invalid v2 index');
    const entries: EggRepositoryPreview['entries'] = index.eggs.map((entry) => {
      if (
        !record(entry) ||
        typeof entry.id !== 'string' ||
        !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(entry.id) ||
        typeof entry.path !== 'string' ||
        !/^eggs-v2\/(bots|games|applications)\/[a-z0-9-]+\/egg\.json$/.test(
          entry.path,
        ) ||
        typeof entry.name !== 'string' ||
        !entry.name.trim() ||
        entry.name.length > 100 ||
        typeof entry.version !== 'string' ||
        !/^\d+\.\d+\.\d+$/.test(entry.version)
      )
        throw new Error('Invalid v2 entry');
      return {
        path: entry.path,
        key: entry.id,
        name: entry.name,
        version: entry.version,
        minPanelVersion: readEggMinimumPanelVersion(entry.minPanelVersion),
        manifest: null,
        state: 'UNSUPPORTED',
        error: 'EGG_V2_INSTALLER_NOT_READY',
      };
    });
    if (
      new Set(entries.map((entry) => entry.key)).size !== entries.length ||
      new Set(entries.map((entry) => entry.path)).size !== entries.length
    )
      throw new Error('Duplicate v2 entries');
    for (const entry of entries) {
      if (
        !/^tyravex\.minecraft\.java\.(vanilla|paper|folia|canvas|spongevanilla|arclight|spigot|purpur|fabric|quilt|forge|neoforge)$/.test(
          entry.key,
        ) &&
        !/^tyravex\.minecraft\.proxy\.(velocity|bungeecord)$/.test(entry.key) &&
        ![
          'tyravex.valheim.vanilla',
          'tyravex.hytale.vanilla',
          'tyravex.sevendaystodie.vanilla',
        ].includes(entry.key) &&
        !steamGameRecipe(entry.key) &&
        !nativeArchiveRecipe(entry.key)
      )
        continue;
      try {
        const sourceUrl = new URL(entry.path, pinnedUrl).href;
        const raw = await remote.getJson(sourceUrl);
        const manifest = adaptRepositoryEgg(raw);
        if (
          manifest.id !== entry.key ||
          manifest.version !== entry.version ||
          manifest.name !== entry.name
        )
          throw new Error('Registry metadata mismatch');
        Object.assign(entry, {
          manifest,
          state: 'NEW',
          sourceUrl,
          sha256: eggDigest(raw),
          error: undefined,
        });
      } catch {
        entry.state = 'INVALID';
        entry.error = 'Game Egg is unavailable or invalid';
      }
    }
    return { entries, warnings: [] };
  } catch {
    return { entries: [], warnings: ['EGG_V2_CATALOG_UNAVAILABLE'] };
  }
}
