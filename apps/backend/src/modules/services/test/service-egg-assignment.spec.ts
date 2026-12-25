import { PrismaService } from '@/prisma/prisma.service';
import { ServicesService } from '../services.service';
import { adaptRepositoryEgg } from '@/modules/eggs/catalog/egg-repository.adapter';
import discord from '@/modules/eggs/test/fixtures/catalog-v1/discord-nodejs.json';

describe('Legacy owner Egg assignment', () => {
  const tx = {
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn(), update: jest.fn() },
    job: { findFirst: jest.fn() },
    egg: { findUnique: jest.fn() },
    serviceEggConfiguration: { deleteMany: jest.fn(), create: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const service = new ServicesService({
    $transaction: (callback: (db: typeof tx) => unknown) => callback(tx),
  } as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: 'service' }]);
    tx.service.findUnique.mockResolvedValue({
      id: 'service',
      eggId: 'old-egg',
      installStatus: 'DRAFT',
      category: { key: 'discord_bot' },
    });
    tx.service.update.mockResolvedValue({ id: 'service', eggId: 'new-egg' });
    tx.egg.findUnique.mockResolvedValue({
      id: 'new-egg',
      key: discord.id,
      version: discord.version,
      repositoryId: 'repository',
      manifest: adaptRepositoryEgg(discord),
      isEnabled: true,
      approvalStatus: 'APPROVED',
      repository: { status: 'ENABLED' },
    });
  });
  it('drops previous source and credentials and assigns the approved runtime defaults', async () => {
    await service.assignEgg('service', 7, 'new-egg');
    expect(tx.serviceEggConfiguration.deleteMany).toHaveBeenCalledWith({
      where: { serviceId: 'service' },
    });
    expect(tx.serviceEggConfiguration.create).toHaveBeenCalledWith({
      data: {
        serviceId: 'service',
        profileId: 'discordjs',
        runtimeVersion: '22',
      },
    });
    expect(tx.service.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { eggId: 'new-egg', dockerImage: 'node:22-bookworm-slim' },
      }),
    );
  });
  it('refuses assignment during a pending installation before changing any configuration', async () => {
    tx.job.findFirst.mockResolvedValue({ id: 'install-job' });
    await expect(service.assignEgg('service', 7, 'new-egg')).rejects.toThrow(
      'locked',
    );
    expect(tx.service.update).not.toHaveBeenCalled();
    expect(tx.serviceEggConfiguration.deleteMany).not.toHaveBeenCalled();
  });
  it('does not clear credentials when the same Egg is assigned again', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service',
      eggId: 'new-egg',
      installStatus: 'DRAFT',
      category: { key: 'discord_bot' },
    });
    await service.assignEgg('service', 7, 'new-egg');
    expect(tx.serviceEggConfiguration.deleteMany).not.toHaveBeenCalled();
  });
});
