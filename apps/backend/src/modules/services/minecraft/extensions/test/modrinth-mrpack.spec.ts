import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import { resolveMrpack, safePackDestination } from '../modrinth-mrpack';
import { modrinthArtifact, ModrinthProvider } from '../modrinth.provider';

const identity = {
  engine: 'fabric',
  gameVersion: '1.21.1',
  engineVersion: '0.16.0',
};
async function pack(
  changes: Record<string, unknown> = {},
  overrides: Record<string, string> = {},
) {
  const zip = new JSZip();
  zip.file(
    'modrinth.index.json',
    JSON.stringify({
      formatVersion: 1,
      game: 'minecraft',
      dependencies: { minecraft: '1.21.1', 'fabric-loader': '0.16.0' },
      files: [
        {
          path: 'mods/example.jar',
          hashes: { sha512: 'a'.repeat(128) },
          downloads: [
            'https://cdn.modrinth.com/data/project/versions/version/example.jar',
          ],
          fileSize: 100,
          env: { server: 'required' },
        },
        {
          path: 'mods/client.jar',
          hashes: {},
          downloads: [],
          fileSize: 10,
          env: { server: 'unsupported' },
        },
      ],
      ...changes,
    }),
  );
  for (const [name, content] of Object.entries(overrides))
    zip.file(name, content);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
describe('Modrinth server modpack planning', () => {
  it('pins server files and server overrides, skips client-only files', async () => {
    const data = await pack(
      {},
      {
        'overrides/config/example.json': '{"value":1}',
        'server-overrides/config/example.json': '{"value":2}',
        'overrides/options.txt': 'clientOnly=true',
        'client-overrides/config/client.json': '{"client":true}',
      },
    );
    const result = await resolveMrpack(data, identity, 'project', 'release');
    expect(result.loaderVersion).toBe('0.16.0');
    expect(result.files).toHaveLength(2);
    const config = result.files.find((file) => file.kind === 'config')!;
    expect(Buffer.from(config.contentBase64!, 'base64').toString()).toBe(
      '{"value":2}',
    );
    expect(config.sha512).toBe(
      createHash('sha512').update('{"value":2}').digest('hex'),
    );
  });
  it('requires an exact installed loader and Minecraft version', async () => {
    const data = await pack();
    await expect(
      resolveMrpack(data, { ...identity, engineVersion: '0.15.0' }, 'p', 'v'),
    ).rejects.toThrow('MC_MODPACK_LOADER_VERSION_REQUIRED');
    await expect(
      resolveMrpack(data, { ...identity, engineVersion: '0.15.0' }, 'p', 'v'),
    ).rejects.toMatchObject({
      response: {
        message: 'MC_MODPACK_LOADER_VERSION_REQUIRED',
        requirements: {
          engine: 'fabric',
          gameVersion: '1.21.1',
          loaderVersion: '0.16.0',
        },
      },
    });
    await expect(
      resolveMrpack(data, { ...identity, gameVersion: '1.20.1' }, 'p', 'v'),
    ).rejects.toThrow('MC_MODPACK_INCOMPATIBLE');
  });
  it.each([
    'server.properties',
    '../outside',
    'config/../../server.properties',
    'config/.hidden',
    '/config/test.json',
    'config\\test.json',
  ])('rejects managed or escaping path %s', (name) =>
    expect(safePackDestination(name)).toBe(false),
  );
  it('blocks managed network overrides and untrusted downloads', async () => {
    await expect(
      resolveMrpack(
        await pack({}, { 'overrides/server.properties': 'server-port=1234' }),
        identity,
        'p',
        'v',
      ),
    ).rejects.toThrow('MC_MODPACK_FILE_UNSUPPORTED');
    await expect(
      resolveMrpack(
        await pack({
          files: [
            {
              path: 'mods/x.jar',
              hashes: { sha512: 'a'.repeat(128) },
              fileSize: 1,
              downloads: ['https://attacker.example/file.jar'],
            },
          ],
        }),
        identity,
        'p',
        'v',
      ),
    ).rejects.toThrow('MC_EXTENSION_SOURCE_UNTRUSTED');
  });
  it('rejects oversized inflated overrides before extraction', async () => {
    await expect(
      resolveMrpack(
        await pack(
          {},
          { 'overrides/config/large.json': 'a'.repeat(2 * 1024 * 1024 + 1) },
        ),
        identity,
        'p',
        'v',
      ),
    ).rejects.toThrow('MC_MODPACK_TOO_LARGE');
  });
});
describe('Modrinth artifacts and recursive dependency pins', () => {
  const version = (id: string, project: string) => ({
    id,
    project_id: project,
    loaders: ['fabric'],
    game_versions: ['1.21.1'],
    dependencies: [],
    files: [
      {
        filename: `${project}.jar`,
        size: 100,
        url: `https://cdn.modrinth.com/data/${project}/versions/${id}/${project}.jar`,
        hashes: { sha512: 'a'.repeat(128) },
      },
    ],
  });
  it('does not accept lookalike domains or incompatible loaders', () => {
    const source = version('release', 'project');
    expect(() =>
      modrinthArtifact({ ...source, loaders: ['forge'] }, 'fabric', '1.21.1'),
    ).toThrow('MC_EXTENSION_INCOMPATIBLE');
    source.files[0].url =
      'https://cdn.modrinth.com.attacker.example/data/p.jar';
    expect(() => modrinthArtifact(source, 'fabric', '1.21.1')).toThrow(
      'MC_EXTENSION_SOURCE_UNTRUSTED',
    );
  });
  it('accepts a declared Spigot plugin on Paper but never on Fabric', () => {
    const plugin = { ...version('release', 'plugin'), loaders: ['spigot'] };
    expect(modrinthArtifact(plugin, 'paper', '1.21.1').kind).toBe('plugin');
    expect(() => modrinthArtifact(plugin, 'fabric', '1.21.1')).toThrow(
      'MC_EXTENSION_INCOMPATIBLE',
    );
  });
  it('includes required pinned dependencies in the plan', async () => {
    const parent = {
      ...version('rootversion', 'root'),
      dependencies: [
        { dependency_type: 'required', version_id: 'dependencyversion' },
      ],
    };
    const remote = {
      getJson: jest.fn((url: string) =>
        Promise.resolve(
          url.includes('/project/root/version')
            ? [parent]
            : version('dependencyversion', 'dependency'),
        ),
      ),
    };
    const provider = new ModrinthProvider(remote);
    const result = await provider.resolve('root', 'fabric', '1.21.1');
    expect(result.files.map((file) => file.projectId)).toEqual([
      'dependency',
      'root',
    ]);
  });
});
