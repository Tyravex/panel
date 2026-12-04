import { ArtworkService, artworkTargetKey } from '../artwork.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ArtworkStore } from '../artwork.store';
describe('Service artwork scope', () => {
  const prisma = {
    service: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    serviceMember: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    artworkChoice: { findMany: jest.fn() },
  };
  let service: ArtworkService;
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.service.findUnique.mockResolvedValue({ userId: 42 });
    prisma.serviceMember.findUnique.mockResolvedValue(null);
    prisma.$queryRaw.mockResolvedValue([{ id: 'own' }]);
    prisma.$transaction.mockImplementation(
      (work: (tx: typeof prisma) => unknown) => work(prisma),
    );
    service = new ArtworkService(
      prisma as unknown as PrismaService,
      {} as ArtworkStore,
    );
    prisma.service.findFirst.mockResolvedValue({
      id: 'own',
      categoryId: 'bots',
      artworkChoiceId: null,
      egg: { repositoryId: 'official', key: 'node' },
      eggConfiguration: { profileId: 'bot' },
    });
    prisma.artworkChoice.findMany.mockResolvedValue([]);
  });
  it('never loads another owner’s service', async () => {
    prisma.service.findUnique.mockResolvedValue({ userId: 7 });
    await expect(service.forService('other', 42)).rejects.toThrow();
    expect(prisma.service.findFirst).not.toHaveBeenCalled();
    expect(prisma.artworkChoice.findMany).not.toHaveBeenCalled();
  });
  it('resolves service before variant, Egg and category', async () => {
    prisma.artworkChoice.findMany.mockResolvedValue([
      {
        id: 'category',
        targetKind: 'CATEGORY',
        targetKey: 'bots',
        isEnabled: true,
        isDefault: true,
        sortOrder: 0,
      },
      {
        id: 'egg',
        targetKind: 'EGG',
        targetKey: '["official","node"]',
        isEnabled: true,
        isDefault: true,
        sortOrder: 0,
      },
      {
        id: 'variant',
        targetKind: 'PROFILE',
        targetKey: '["official","node","bot"]',
        isEnabled: true,
        isDefault: true,
        sortOrder: 0,
      },
      {
        id: 'service',
        targetKind: 'SERVICE',
        targetKey: 'own',
        isEnabled: true,
        isDefault: true,
        sortOrder: 0,
      },
    ]);
    expect((await service.forService('own', 42)).effective?.id).toBe('service');
  });
  it('keeps repository namespaces distinct across versions', () =>
    expect(artworkTargetKey('official', 'node', 'bot')).not.toBe(
      artworkTargetKey('community', 'node', 'bot'),
    ));
  it('rejects a choice outside eligible targets', async () => {
    await expect(
      service.select('own', 42, { choiceId: 'foreign' }),
    ).rejects.toThrow();
    expect(prisma.service.updateMany).not.toHaveBeenCalled();
  });
  it('rechecks ownership when saving', async () => {
    prisma.service.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.select('own', 42, { choiceId: null }),
    ).rejects.toThrow();
    expect(prisma.service.updateMany).toHaveBeenCalledWith({
      where: { id: 'own' },
      data: { artworkChoiceId: null },
    });
  });
});
