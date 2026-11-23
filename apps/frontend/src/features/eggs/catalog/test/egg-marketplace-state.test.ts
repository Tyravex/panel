import { describe, expect, it } from 'vitest';
import type { EggRepositoryDefinition } from '@shared/types';
import { eggMarketplaceState, latestMarketplaceEntries, type MarketplaceEntry } from '../egg-marketplace-state';

const entry = { key: 'tyravex.discord.nodejs', version: '1.2.0', path: 'node.json', state: 'NEW', manifest: null } as MarketplaceEntry;
const local = (version: string, services = 0): EggRepositoryDefinition => ({ id: version, key: entry.key, name: 'Discord', version, approvalStatus: 'APPROVED', isEnabled: true, _count: { services } });
describe('Marketplace local state', () => {
  it('marks an existing version added even if its approval is pending', () => {
    expect(eggMarketplaceState(entry, [{ ...local('1.2.0'), approvalStatus: 'PENDING' }])).toMatchObject({ added: true, importable: false, updateAvailable: false });
  });
  it('distinguishes a newer catalog version from an already downloaded update', () => {
    expect(eggMarketplaceState(entry, [local('1.1.0')])).toMatchObject({ added: true, importable: true, updateAvailable: true });
    expect(eggMarketplaceState(entry, [local('1.1.0'), local('1.2.0')])).toMatchObject({ added: true, importable: false, updateAvailable: false });
  });
  it('sums assigned services across local versions and selects versions numerically', () => {
    const state = eggMarketplaceState(entry, [local('1.2.0', 2), local('1.10.0', 3)]);
    expect(state.latest?.version).toBe('1.10.0'); expect(state.serviceCount).toBe(5); expect(state.importable).toBe(false);
  });
  it('does not count definitions for a different Egg identity', () => {
    expect(eggMarketplaceState(entry, [{ ...local('1.2.0'), key: 'other.egg' }])).toMatchObject({ added: false, serviceCount: 0, importable: true });
  });
  it('never offers an import for unsupported or conflicting definitions', () => {
    for (const state of ['UNSUPPORTED', 'CONFLICT', 'INVALID'] as const) expect(eggMarketplaceState({ ...entry, state }, []).importable).toBe(false);
  });
  it('keeps one catalog card per identity, selecting the highest version', () => {
    expect(latestMarketplaceEntries([entry, { ...entry, version: '1.1.0', path: 'old.json' }, { ...entry, version: '1.10.0', path: 'latest.json' }])).toEqual([{ ...entry, version: '1.10.0', path: 'latest.json' }]);
  });
});
