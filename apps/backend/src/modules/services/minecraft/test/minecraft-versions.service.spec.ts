import { MinecraftVersionsService } from '../minecraft-versions.service';
import {
  filterMinecraftVersions,
  validateMinecraftVersionPolicy,
} from '../minecraft-version-policy';

const hash = 'a'.repeat(40);
const entry = (id: string, type = 'release') => ({
  id,
  type,
  url: `https://piston-meta.mojang.com/v1/packages/${hash}/${id}.json`,
  releaseTime: '2026-11-01T00:00:00Z',
});
const policy = { channels: ['release' as const], allowlist: [] };
const metadata = (id = '1.21.4', javaMajor = 21) => ({
  id,
  javaVersion: { majorVersion: javaMajor },
  downloads: {
    server: {
      url: `https://piston-data.mojang.com/v1/objects/${hash}/server.jar`,
      sha1: hash,
      size: 1024,
    },
  },
});

describe('Minecraft official versions', () => {
  let getJson: jest.Mock;
  let service: MinecraftVersionsService;
  beforeEach(() => {
    getJson = jest.fn();
    service = new MinecraftVersionsService({ getJson });
  });
  it('lists every release without selecting one and caches the catalog', async () => {
    getJson.mockResolvedValue({
      versions: [entry('1.21.4'), entry('26.3'), entry('26w01a', 'snapshot')],
    });
    expect((await service.list(policy)).map((version) => version.id)).toEqual([
      '1.21.4',
      '26.3',
    ]);
    await service.list(policy);
    expect(getJson).toHaveBeenCalledTimes(1);
  });
  it('intersects the administrator allowlist with allowed channels', async () => {
    getJson.mockResolvedValue({
      versions: [entry('1.21.4'), entry('26.3'), entry('26w01a', 'snapshot')],
    });
    expect(
      (await service.list({ ...policy, allowlist: ['26.3', '26w01a'] })).map(
        (version) => version.id,
      ),
    ).toEqual(['26.3']);
  });
  it('shares concurrent index requests and does not retain failed requests', async () => {
    getJson
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ versions: [entry('1.21.4')] });
    await expect(
      Promise.all([service.list(policy), service.list(policy)]),
    ).rejects.toThrow('offline');
    expect(await service.list(policy)).toHaveLength(1);
    expect(getJson).toHaveBeenCalledTimes(2);
  });
  it('resolves a pinned official artifact and the required Java version', async () => {
    getJson
      .mockResolvedValueOnce({ versions: [entry('26.3')] })
      .mockResolvedValueOnce(metadata('26.3', 25));
    expect(await service.resolve('26.3', policy)).toEqual({
      version: '26.3',
      url: `https://piston-data.mojang.com/v1/objects/${hash}/server.jar`,
      sha1: hash,
      bytes: 1024,
      javaMajor: 25,
    });
  });
  it('rejects a version outside policy before fetching its metadata', async () => {
    getJson.mockResolvedValue({ versions: [entry('1.21.4')] });
    await expect(
      service.resolve('1.21.4', { ...policy, allowlist: ['26.3'] }),
    ).rejects.toThrow('not allowed');
    expect(getJson).toHaveBeenCalledTimes(1);
  });
  it.each([
    'https://evil.example/server.jar',
    `https://piston-data.mojang.com/v1/objects/${'b'.repeat(40)}/server.jar`,
  ])('rejects forged download %s', async (url) => {
    const document = metadata();
    document.downloads.server.url = url;
    getJson
      .mockResolvedValueOnce({ versions: [entry('1.21.4')] })
      .mockResolvedValueOnce(document);
    await expect(service.resolve('1.21.4', policy)).rejects.toThrow(
      'Invalid official',
    );
  });
  it('reports missing official server artifacts instead of using a mirror', async () => {
    getJson
      .mockResolvedValueOnce({ versions: [entry('1.21.4')] })
      .mockResolvedValueOnce({ id: '1.21.4', downloads: {} });
    await expect(service.resolve('1.21.4', policy)).rejects.toThrow(
      'no official server',
    );
  });
  it.each([
    { ...entry('1.21.4'), url: 'https://localhost/version.json' },
    { ...entry('1.21.4'), type: 'custom' },
    { ...entry('1.21.4'), releaseTime: 'invalid' },
  ])('rejects unsafe index entries', async (invalid) => {
    getJson.mockResolvedValue({ versions: [invalid] });
    await expect(service.list(policy)).rejects.toThrow('Invalid official');
  });
  it('rejects duplicate version IDs', async () => {
    getJson.mockResolvedValue({ versions: [entry('1.21.4'), entry('1.21.4')] });
    await expect(service.list(policy)).rejects.toThrow('Invalid official');
  });
  it.each([
    { channels: [], allowlist: [] },
    { ...policy, allowlist: ['1', '1'] },
    { ...policy, injected: true },
  ])('validates version policies', (invalid) => {
    expect(() => validateMinecraftVersionPolicy(invalid)).toThrow();
  });
  it('allows explicit snapshot selection', () => {
    expect(
      filterMinecraftVersions(
        [{ id: '26w01a', channel: 'snapshot', releasedAt: '2026-01-01' }],
        { channels: ['snapshot'], allowlist: [] },
      ),
    ).toHaveLength(1);
  });
});
