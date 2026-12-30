import { previewOfficialV2 } from '../egg-v2-catalog-preview';
import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { TYRAVEX_EGGS_INDEX } from '../egg-source';
import { minecraftEggV2 } from './fixtures/minecraft-egg';

describe('Pinned official v2 catalog visibility', () => {
  const entry = {
    ...minecraftEggV2.metadata,
    path: 'eggs-v2/games/minecraft-java-vanilla/egg.json',
  };
  const source = `https://raw.githubusercontent.com/Tyravex/tyravex-eggs/${'a'.repeat(40)}/registry.json`;
  let getJson: jest.Mock;
  beforeEach(() => {
    getJson = jest
      .fn()
      .mockImplementation((url: string) =>
        Promise.resolve(
          url.endsWith('registry.v2.json')
            ? { schemaVersion: 2, eggs: [entry] }
            : minecraftEggV2,
        ),
      );
  });
  const remote = () => ({ getJson }) as unknown as RemoteJsonService;
  it('adapts supported Minecraft from the same pinned commit for import', async () => {
    expect(
      await previewOfficialV2(TYRAVEX_EGGS_INDEX, source, remote()),
    ).toMatchObject({
      entries: [
        {
          key: entry.id,
          name: entry.name,
          state: 'NEW',
          manifest: { catalog: { install: { mode: 'minecraft' } } },
        },
      ],
      warnings: [],
    });
    expect(getJson).toHaveBeenCalledWith(
      source.replace('registry.json', 'registry.v2.json'),
    );
  });
  it('never reads an implicit second catalog from community repositories', async () => {
    expect(
      await previewOfficialV2(
        'https://example.com/registry.json',
        source,
        remote(),
      ),
    ).toEqual({ entries: [], warnings: [] });
    expect(getJson).not.toHaveBeenCalled();
  });
  it('retains the declared minimum outside the normalized immutable manifest', async () => {
    getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('registry.v2.json')
          ? {
              schemaVersion: 2,
              eggs: [{ ...entry, minPanelVersion: '1.0.0-rc.1' }],
            }
          : minecraftEggV2,
      ),
    );
    const result = await previewOfficialV2(
      TYRAVEX_EGGS_INDEX,
      source,
      remote(),
    );
    expect(result.entries[0]).toMatchObject({
      state: 'NEW',
      minPanelVersion: '1.0.0-rc.1',
    });
    expect(result.entries[0].manifest).not.toHaveProperty('minPanelVersion');
  });
  it('rejects invalid minimum versions in the official index', async () => {
    getJson.mockResolvedValue({
      schemaVersion: 2,
      eggs: [{ ...entry, minPanelVersion: '1.0.0-rc.01' }],
    });
    expect(
      (await previewOfficialV2(TYRAVEX_EGGS_INDEX, source, remote())).warnings,
    ).toEqual(['EGG_V2_CATALOG_UNAVAILABLE']);
  });
  it('preserves the usable v1 catalog when the optional v2 document is unavailable', async () => {
    getJson.mockRejectedValue(new Error('unavailable'));
    expect(
      await previewOfficialV2(TYRAVEX_EGGS_INDEX, source, remote()),
    ).toEqual({ entries: [], warnings: ['EGG_V2_CATALOG_UNAVAILABLE'] });
  });
  it('rejects unsafe v2 paths', async () => {
    getJson.mockResolvedValue({
      schemaVersion: 2,
      eggs: [{ ...entry, path: '../egg.json' }],
    });
    expect(
      (await previewOfficialV2(TYRAVEX_EGGS_INDEX, source, remote())).entries,
    ).toEqual([]);
  });
});
