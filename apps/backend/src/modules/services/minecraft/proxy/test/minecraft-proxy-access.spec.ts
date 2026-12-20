import type { PrismaService } from '@/prisma/prisma.service';
import { MinecraftProxyService } from '../minecraft-proxy.service';
import type { MinecraftProxyProvider } from '../minecraft-proxy.provider';
import type { SaveMinecraftProxyConfiguration } from '@shared/types';

describe('Proxy configuration access boundaries', () => {
  function fixture() {
    const original = {
      id: 'p1',
      userId: 7,
      updatedAt: new Date('2026-12-20T00:00:00Z'),
      installStatus: 'DRAFT',
      egg: {
        manifest: {
          catalog: {
            install: { mode: 'minecraft-proxy' },
            proxy: { engine: 'velocity' },
          },
        },
      },
      softwareConfiguration: null,
    };
    const db = {
      service: {
        findUnique: jest.fn().mockResolvedValue(original),
        findMany: jest.fn(),
      },
      serviceMember: {
        findUnique: jest.fn().mockResolvedValue({
          permissions: ['service:view'],
          user: { isActive: true },
        }),
      },
      $transaction: jest.fn(),
    };
    const provider = { versions: jest.fn(), resolve: jest.fn() };
    return {
      db,
      provider,
      service: new MinecraftProxyService(
        db as unknown as PrismaService,
        provider as unknown as MinecraftProxyProvider,
      ),
      input: {
        expectedUpdatedAt: original.updatedAt.toISOString(),
        version: '3.5.1',
        motd: 'Network',
        maxPlayers: 100,
        backends: [],
        fallback: [],
      } as SaveMinecraftProxyConfiguration,
    };
  }
  it('service:view alone cannot read proxy settings or candidate services', async () => {
    const f = fixture();
    await expect(f.service.get('p1', 8)).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(f.provider.versions).not.toHaveBeenCalled();
    expect(f.db.service.findMany).not.toHaveBeenCalled();
  });
  it.each(['hostPort', 'bindIp', 'host', 'artifact', 'engine'])(
    'rejects client-controlled %s before resolving downloads or changing data',
    async (key) => {
      const f = fixture();
      await expect(
        f.service.save(
          'p1',
          { ...f.input, [key]: 'unsafe' } as SaveMinecraftProxyConfiguration,
          7,
        ),
      ).rejects.toThrow('PROXY_INVALID_CONFIGURATION');
      expect(f.provider.resolve).not.toHaveBeenCalled();
      expect(f.db.$transaction).not.toHaveBeenCalled();
    },
  );
  it('rejects injected backend endpoints', async () => {
    const f = fixture();
    await expect(
      f.service.save(
        'p1',
        {
          ...f.input,
          backends: [
            { serviceId: 'b1', name: 'lobby', host: 'other-host' } as never,
          ],
          fallback: ['lobby'],
        },
        7,
      ),
    ).rejects.toThrow('PROXY_INVALID_CONFIGURATION');
    expect(f.db.$transaction).not.toHaveBeenCalled();
  });
  it('rejects stale configuration revisions', async () => {
    const f = fixture();
    await expect(
      f.service.save('p1', { ...f.input, expectedUpdatedAt: '2020-01-01' }, 7),
    ).rejects.toThrow('PROXY_INVALID_CONFIGURATION');
    expect(f.provider.resolve).not.toHaveBeenCalled();
  });
});
