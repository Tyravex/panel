import { validateSoftwareTransition } from '../engine-catalog';
import { MinecraftSoftwareProvider } from '../providers/minecraft-software.provider';
import { validateWorkspaceRequest } from '../../workspace/workspace-contract';
import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';

describe('software transition policy', () => {
  it.each([
    ['vanilla', 'paper'],
    ['vanilla', 'fabric'],
    ['paper', 'paper'],
  ])('preserves supported %s → %s data', (from, to) => {
    expect(() =>
      validateSoftwareTransition(from, to, 'CHANGE', true),
    ).not.toThrow();
  });
  it.each([
    ['paper', 'vanilla'],
    ['fabric', 'paper'],
    ['custom', 'vanilla'],
    ['forge', 'fabric'],
  ])('rejects unsupported %s → %s migration', (from, to) => {
    expect(() =>
      validateSoftwareTransition(from, to, 'CHANGE', true),
    ).toThrow();
    expect(() =>
      validateSoftwareTransition(from, to, 'RESET', false),
    ).not.toThrow();
  });
  it('does not expose privileged software payloads through workspace arguments', () => {
    expect(() =>
      validateWorkspaceRequest('software.apply', {
        planId: '12345678-1234-1234-1234-123456789abc',
        plan: { action: 'RESET' },
      }),
    ).toThrow();
    expect(() =>
      validateWorkspaceRequest('software.detect', { force: 'true' }),
    ).toThrow();
    expect(() =>
      validateWorkspaceRequest('software.detect', { force: true }),
    ).not.toThrow();
  });
});

describe('pinned Minecraft providers', () => {
  const getJson = jest.fn();
  const provider = new MinecraftSoftwareProvider({
    getJson,
  } as unknown as RemoteJsonService);
  beforeEach(() => getJson.mockReset());
  it('pins a stable Paper build, its exact size and SHA-256', async () => {
    const hash = 'a'.repeat(64);
    const build = (id: number, channel: string) => ({
      id,
      channel,
      downloads: {
        'server:default': {
          size: 123,
          checksums: { sha256: hash },
          url: `https://fill-data.papermc.io/v1/objects/${hash}/paper.jar`,
        },
      },
    });
    getJson.mockResolvedValue([build(10, 'EXPERIMENTAL'), build(9, 'STABLE')]);
    expect(await provider.resolve('paper', '1.21.4')).toMatchObject({
      version: '9',
      sha256: hash,
      bytes: 123,
    });
    await expect(provider.resolve('paper', '1.21.4', '10')).rejects.toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
  });
  it('rejects provider metadata redirecting artifacts outside the trusted host', async () => {
    getJson.mockResolvedValue([
      {
        id: 1,
        channel: 'STABLE',
        downloads: {
          'server:default': {
            size: 123,
            checksums: { sha256: 'a'.repeat(64) },
            url: 'https://localhost/private.jar',
          },
        },
      },
    ]);
    await expect(provider.resolve('paper', '1.21.4')).rejects.toThrow(
      'SOFTWARE_VERSION_UNAVAILABLE',
    );
  });
  it('pins both the Fabric loader and installer instead of using latest at execution', async () => {
    getJson.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('/installer')
          ? [{ stable: true, version: '1.0.3' }]
          : [{ loader: { stable: true, version: '0.16.10' } }],
      ),
    );
    expect(await provider.resolve('fabric', '1.21.4')).toMatchObject({
      loader: '0.16.10',
      installer: '1.0.3',
      url: 'https://meta.fabricmc.net/v2/versions/loader/1.21.4/0.16.10/1.0.3/server/jar',
    });
    await expect(provider.resolve('unknown-engine', '1.21.4')).rejects.toThrow(
      'SOFTWARE_ENGINE_UNSUPPORTED',
    );
  });
});
