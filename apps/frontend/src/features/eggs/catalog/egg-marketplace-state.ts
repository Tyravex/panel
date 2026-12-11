import type { EggRepositoryDefinition, EggRepositoryPreview } from "@shared/types";
import { isNewerEggVersion } from './egg-version';

export type MarketplaceEntry = EggRepositoryPreview['entries'][number];
export type MarketplaceFilter = 'all' | 'added' | 'notAdded' | 'updates';

export function eggMarketplaceState(entry: MarketplaceEntry, definitions: EggRepositoryDefinition[]) {
  const family = definitions.filter(egg => egg.key === entry.key);
  const latest = family.reduce<EggRepositoryDefinition | undefined>((current, egg) => !current || isNewerEggVersion(egg.version, current.version) ? egg : current, undefined);
  const exact = family.find(egg => egg.version === entry.version);
  const updateAvailable = !!latest && isNewerEggVersion(entry.version, latest.version) && !exact;
  const importable = entry.state === 'NEW' && !exact && (!latest || updateAvailable);
  return {
    added: family.length > 0, latest, exact, updateAvailable, importable,
    serviceCount: family.reduce((sum, egg) => sum + (egg._count?.services ?? 0), 0),
  };
}

/** Keep one Marketplace card per identity; historical definitions remain in Egg details. */
export function latestMarketplaceEntries(entries: MarketplaceEntry[]): MarketplaceEntry[] {
  const groups = new Map<string, MarketplaceEntry>();
  for (const entry of entries) {
    const current = groups.get(entry.key);
    if (!current || isNewerEggVersion(entry.version, current.version) || (!current.version && entry.version)) groups.set(entry.key, entry);
  }
  return [...groups.values()];
}
