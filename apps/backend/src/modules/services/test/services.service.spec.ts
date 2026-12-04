import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ServicesService } from '../services.service';

describe('Service public projection and ownership', () => {
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const findUnique = jest.fn();
  const service = new ServicesService({
    service: { findMany, findFirst, findUnique },
  } as unknown as PrismaService);
  const date = new Date('2026-11-22T12:00:00Z');
  const record = {
    id: 'service-1',
    name: 'Example',
    userId: 7,
    categoryId: 'category-1',
    category: { key: 'game', name: 'Game' },
    egg: null,
    installStatus: 'DRAFT',
    memoryMb: 512,
    cpuPercent: 10,
    diskMb: 512,
    createdAt: date,
    updatedAt: date,
    serverId: 42,
    environmentEncrypted: 'must-never-be-public',
    dockerImage: 'internal-image',
  };
  beforeEach(() => jest.resetAllMocks());
  it.each([1, 7, 999])(
    'restricts service lookup to owner %i',
    async (userId) => {
      findMany.mockResolvedValue([]);
      await expect(service.getUserServices(userId)).resolves.toEqual([]);
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { userId },
              {
                userId: { not: null },
                members: {
                  some: { userId, permissions: { has: 'service:view' } },
                },
              },
            ],
          },
        }),
      );
    },
  );
  it('serializes the public contract even if a provider returns extra fields', async () => {
    findMany.mockResolvedValue([record]);
    const rows = await service.getUserServices(7);
    expect(rows[0]).toMatchObject({
      id: 'service-1',
      category: record.category,
      createdAt: date.toISOString(),
    });
    expect(rows[0]).not.toHaveProperty('serverId');
    expect(rows[0]).not.toHaveProperty('environmentEncrypted');
    expect(rows[0]).not.toHaveProperty('dockerImage');
  });
  it('checks ownership on detail reads and returns no foreign data', async () => {
    findUnique.mockResolvedValue(null);
    await expect(service.getUserService('foreign', 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign' } }),
    );
  });
  it('uses the assigned address on service cards without exposing Docker bind metadata', async () => {
    findMany.mockResolvedValue([
      {
        ...record,
        nodeId: 'node',
        node: { connectionHost: 'default.example.com', domainEndpoint: null },
        portAllocation: {
          nodeId: 'node',
          hostPort: 25565,
          bindIp: '10.0.0.50',
          addressId: 'selected',
          address: {
            host: '198.51.100.5',
            alias: 'games.example.com',
            ipv4: null,
            ipv6: null,
            bindIp: '10.0.0.50',
          },
        },
      },
    ]);
    const rows = await service.getUserServices(7);
    expect(rows[0].connectionAddress).toBe('games.example.com:25565');
    expect(JSON.stringify(rows)).not.toContain('10.0.0.50');
    expect(rows[0]).not.toHaveProperty('portAllocation');
  });
  it('does not expose overfetched Egg manifests or repository metadata', async () => {
    findMany.mockResolvedValue([
      {
        ...record,
        egg: {
          id: 'egg',
          key: 'fixture',
          name: 'Fixture',
          version: '1.0.0',
          isEnabled: true,
          manifest: { internal: 'private-manifest' },
          repository: {
            id: 'repository',
            name: 'Fixture',
            status: 'ENABLED',
            url: 'private-repository-url',
          },
        },
      },
    ]);
    const rows = await service.getUserServices(7);
    expect(rows[0].egg).toMatchObject({
      id: 'egg',
      repository: { id: 'repository' },
    });
    expect(JSON.stringify(rows)).not.toMatch(
      /private-manifest|private-repository-url/,
    );
  });
  it('projects a view-only member to name, type and installation status', async () => {
    findMany.mockResolvedValue([
      {
        ...record,
        userId: 1,
        description: 'private description',
        members: [{ permissions: ['service:view'] }],
        minecraftConfiguration: { serviceId: 'service-1' },
        egg: {
          id: 'egg',
          key: 'tyravex.minecraft.java.vanilla',
          name: 'Vanilla',
          version: '1.2.0',
          isEnabled: true,
          repository: { id: 'repository', name: 'Official', status: 'ENABLED' },
        },
        nodeId: 'node',
        node: { connectionHost: 'private.example.com', domainEndpoint: null },
        portAllocation: { nodeId: 'node', hostPort: 25565, addressId: null },
        presentation: {
          links: [
            {
              kind: 'website',
              label: 'Website',
              url: 'https://private.example.com',
            },
          ],
        },
      },
    ]);
    const [result] = await service.getUserServices(7);
    expect(result).toMatchObject({
      id: record.id,
      name: record.name,
      category: record.category,
      installStatus: 'DRAFT',
      isMinecraft: true,
      description: null,
      connectionAddress: null,
      memoryMb: null,
      cpuPercent: null,
      diskMb: null,
      egg: null,
      userId: null,
      createdAt: null,
      updatedAt: null,
      webLinks: [],
    });
    expect(JSON.stringify(result)).not.toContain('private');
    expect(result.access?.permissions).toEqual(['service:view']);
  });
  it('keeps resources, software and network grants independent of account settings', async () => {
    findMany.mockResolvedValue([
      {
        ...record,
        userId: 1,
        description: 'private description',
        members: [
          {
            permissions: [
              'service:view',
              'service:resources:view',
              'service:network:view',
              'service:software:view',
            ],
          },
        ],
        nodeId: 'node',
        node: { connectionHost: 'games.example.com', domainEndpoint: null },
        portAllocation: { nodeId: 'node', hostPort: 25565, addressId: null },
        egg: {
          id: 'egg',
          key: 'tyravex.minecraft.java.vanilla',
          name: 'Vanilla',
          version: '1.2.0',
          isEnabled: true,
          repository: { id: 'repository', name: 'Official', status: 'ENABLED' },
        },
      },
    ]);
    const [result] = await service.getUserServices(7);
    expect(result.memoryMb).toBe(512);
    expect(result.connectionAddress).toBe('games.example.com:25565');
    expect(result.egg?.id).toBe('egg');
    expect(result.description).toBeNull();
    expect(result.createdAt).toBeNull();
  });
  it('propagates database failures without an unfiltered fallback', async () => {
    findMany.mockRejectedValue(new Error('Database unavailable'));
    await expect(service.getUserServices(7)).rejects.toThrow(
      'Database unavailable',
    );
  });
});
