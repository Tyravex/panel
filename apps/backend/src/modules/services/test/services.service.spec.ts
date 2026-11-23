import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ServicesService } from '../services.service';

describe('Service public projection and ownership', () => {
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const service = new ServicesService({
    service: { findMany, findFirst },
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
        expect.objectContaining({ where: { userId } }),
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
    findFirst.mockResolvedValue(null);
    await expect(service.getUserService('foreign', 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign', userId: 7 } }),
    );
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
  it('propagates database failures without an unfiltered fallback', async () => {
    findMany.mockRejectedValue(new Error('Database unavailable'));
    await expect(service.getUserServices(7)).rejects.toThrow(
      'Database unavailable',
    );
  });
});
