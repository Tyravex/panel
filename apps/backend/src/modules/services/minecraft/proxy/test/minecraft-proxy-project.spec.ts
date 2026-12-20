import type { Prisma } from '@prisma/client';
import { minecraftProxyProject } from '../minecraft-proxy-project';

describe('Proxy target authorization and current allocations', () => {
  function fixture() {
    const proxy = {
      id: 'proxy1',
      userId: 7,
      egg: { manifest: { catalog: { proxy: { engine: 'velocity' } } } },
      portAllocation: {
        nodeId: 'n1',
        protocol: 'tcp',
        hostPort: 25580,
        bindIp: '0.0.0.0',
      },
      softwareConfiguration: {
        runtime: {
          proxyDefinition: {
            input: {
              motd: 'Network',
              maxPlayers: 100,
              backends: [{ serviceId: 'backend1', name: 'lobby' }],
              fallback: ['lobby'],
            },
            artifact: {
              engine: 'velocity',
              version: '3.5.1-615',
              url: `https://fill-data.papermc.io/v1/objects/${'a'.repeat(64)}/velocity.jar`,
              sha256: 'a'.repeat(64),
              bytes: 12,
            },
          },
        },
      },
    };
    const backend = {
      id: 'backend1',
      userId: 7,
      nodeId: 'n2',
      installStatus: 'INSTALLED',
      egg: { manifest: { catalog: { install: { mode: 'minecraft' } } } },
      node: { connectionHost: '10.0.0.2' },
      portAllocation: { nodeId: 'n2', hostPort: 25591 },
    };
    const findUnique = jest
      .fn()
      .mockImplementation(({ where }: { where: { id: string } }) =>
        where.id === 'proxy1' ? proxy : backend,
      );
    return {
      proxy,
      backend,
      db: { service: { findUnique } } as unknown as Prisma.TransactionClient,
    };
  }
  it('resolves hosts and ports from allocations at dispatch instead of stale input', async () => {
    const f = fixture();
    expect(await minecraftProxyProject(f.db, 'proxy1', 'n1')).toMatchObject({
      hostPort: 25580,
      proxy: { backends: [{ name: 'lobby', host: '10.0.0.2', port: 25591 }] },
    });
    f.backend.portAllocation.hostPort = 25592;
    expect(
      (await minecraftProxyProject(f.db, 'proxy1', 'n1')).proxy.backends[0]
        .port,
    ).toBe(25592);
  });
  it('rejects another tenant even when the target service ID is known', async () => {
    const f = fixture();
    f.backend.userId = 8;
    await expect(minecraftProxyProject(f.db, 'proxy1', 'n1')).rejects.toThrow(
      'PROXY_BACKEND_UNAVAILABLE',
    );
  });
  it.each(['localhost', '127.0.0.1', '::1', '0.0.0.0'])(
    'rejects unreachable loopback target %s',
    async (host) => {
      const f = fixture();
      f.backend.node.connectionHost = host;
      await expect(minecraftProxyProject(f.db, 'proxy1', 'n1')).rejects.toThrow(
        'PROXY_BACKEND_ADDRESS_REQUIRED',
      );
    },
  );
  it('rejects an allocation left on a different node', async () => {
    const f = fixture();
    f.backend.portAllocation.nodeId = 'old-node';
    await expect(minecraftProxyProject(f.db, 'proxy1', 'n1')).rejects.toThrow(
      'PROXY_BACKEND_UNAVAILABLE',
    );
  });
  it('rejects a proxy allocation belonging to a different node', async () => {
    const f = fixture();
    await expect(
      minecraftProxyProject(f.db, 'proxy1', 'other-node'),
    ).rejects.toThrow('PROXY_CONFIGURATION_REQUIRED');
  });
});
