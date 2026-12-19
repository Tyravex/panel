import { ModrinthProvider } from '../modrinth.provider';
import { catalogOptions, extensionIcon } from '../modrinth-catalog';

const version = (changes: Record<string, unknown> = {}) => ({
  id: 'release1',
  project_id: 'project',
  name: 'Release',
  version_type: 'release',
  version_number: '1.0',
  loaders: ['fabric'],
  game_versions: ['1.21.1'],
  dependencies: [],
  files: [
    {
      filename: 'example.jar',
      url: 'https://cdn.modrinth.com/data/p/example.jar',
      size: 12,
      hashes: { sha512: 'a'.repeat(128) },
    },
  ],
  ...changes,
});

describe('Engine-bound Modrinth catalog', () => {
  const getJson = jest.fn<Promise<unknown>, [string]>();
  let provider: ModrinthProvider;
  beforeEach(() => {
    jest.resetAllMocks();
    provider = new ModrinthProvider({
      getJson,
    });
  });
  it.each(['vanilla', 'custom', '__proto__', 'constructor'])(
    'rejects unsupported engine %s before contacting a provider',
    async (engine) => {
      await expect(provider.search('', engine, '1.21.1')).rejects.toThrow(
        'MC_EXTENSION_ENGINE_REQUIRED',
      );
      expect(getJson).not.toHaveBeenCalled();
    },
  );
  it('pins engine, game, project type and both server-environment exclusions using AND facets', async () => {
    getJson.mockResolvedValue({
      hits: [
        {
          project_id: 'p',
          title: 'Project',
          description: 'Help',
          author: 'Creator',
          icon_url: 'https://cdn.modrinth.com/data/p/icon.png',
          downloads: 123,
        },
      ],
      total_hits: 41,
    });
    const result = await provider.search('permissions', 'paper', '1.21.1', {
      offset: 20,
      sort: 'downloads',
    });
    const url = new URL(getJson.mock.calls[0][0]);
    expect(url.origin).toBe('https://api.modrinth.com');
    expect(url.searchParams.get('offset')).toBe('20');
    expect(url.searchParams.get('index')).toBe('downloads');
    expect(JSON.parse(url.searchParams.get('facets')!)).toEqual([
      ['categories:paper', 'categories:spigot', 'categories:bukkit'],
      ['versions:1.21.1'],
      ['project_type:mod', 'project_type:plugin'],
      ['environment!=client_only'],
      ['environment!=singleplayer_only'],
    ]);
    expect(result).toMatchObject({
      total: 41,
      offset: 20,
      limit: 20,
      hits: [{ kind: 'plugin', author: 'Creator', downloads: 123 }],
    });
  });
  it('keeps modpack searches separate and forbids plugins on a modded engine', async () => {
    getJson.mockResolvedValue({ hits: [], total_hits: 0 });
    await provider.search('', 'fabric', '1.21.1', { kind: 'modpack' });
    expect(
      JSON.parse(new URL(getJson.mock.calls[0][0]).searchParams.get('facets')!),
    ).toContainEqual(['project_type:modpack']);
    expect(() => catalogOptions('fabric', { kind: 'plugin' })).toThrow(
      'MC_EXTENSION_INCOMPATIBLE',
    );
    expect(() => catalogOptions('paper', { kind: 'modpack' })).toThrow(
      'MC_EXTENSION_INCOMPATIBLE',
    );
  });
  it.each([-1, 2001, NaN, 0.5])('rejects invalid pagination %s', (offset) => {
    expect(() => catalogOptions('fabric', { offset })).toThrow(
      'MC_INVALID_REQUEST',
    );
  });
  it.each([
    'javascript:alert(1)',
    'http://cdn.modrinth.com/icon',
    'https://localhost/icon',
    'https://user@cdn.modrinth.com/icon',
    'https://cdn.modrinth.com:8443/icon',
  ])('drops unsafe project icon %s', (url) => {
    expect(extensionIcon(url)).toBeNull();
  });
  it('filters version choices by exact project, loader, game and server environment', async () => {
    getJson.mockResolvedValue([
      version(),
      version({ id: 'other', project_id: 'wrong' }),
      version({ id: 'old', game_versions: ['1.20.1'] }),
      version({ id: 'forge', loaders: ['forge'] }),
      version({ id: 'client', environment: 'client_only' }),
      version({ id: 'malformed', loaders: {} }),
    ]);
    expect(await provider.versions('project', 'fabric', '1.21.1')).toEqual([
      expect.objectContaining({ id: 'release1', channel: 'release' }),
    ]);
  });
  it('pins the selected version and rejects a different project even if compatible', async () => {
    getJson.mockResolvedValue(version());
    expect(
      (await provider.resolve('project', 'fabric', '1.21.1', null, 'release1'))
        .files[0].versionId,
    ).toBe('release1');
    getJson.mockResolvedValue(version({ project_id: 'wrong' }));
    await expect(
      provider.resolve('project', 'fabric', '1.21.1', null, 'release1'),
    ).rejects.toThrow('MC_EXTENSION_INCOMPATIBLE');
    await expect(
      provider.resolve('project', 'fabric', '1.21.1'),
    ).rejects.toThrow('MC_EXTENSION_INCOMPATIBLE');
  });
  it('rejects an API response substituting a required dependency', async () => {
    getJson
      .mockResolvedValueOnce(
        version({
          dependencies: [
            {
              dependency_type: 'required',
              project_id: 'dep',
              version_id: 'dep1',
            },
          ],
        }),
      )
      .mockResolvedValueOnce(version({ project_id: 'other', id: 'dep1' }));
    await expect(
      provider.resolve('project', 'fabric', '1.21.1', null, 'release1'),
    ).rejects.toThrow('MC_EXTENSION_DEPENDENCY_UNRESOLVED');
  });
});
