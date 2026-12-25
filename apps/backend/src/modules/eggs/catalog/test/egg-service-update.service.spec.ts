import { testMatch } from '@/common/test/matchers';
import { EggServiceUpdateService } from '../egg-service-update.service';
import { TYRAVEX_EGGS_INDEX } from '../egg-source';
import type { PrismaService } from '@/prisma/prisma.service';

const manifest = {
  format: 'tyravex-egg',
  formatVersion: 1,
  id: 'tyravex.discord.nodejs',
  name: 'Discord',
  version: '1.1.0',
  category: 'discord_bot',
  runtime: { image: 'node:22-alpine', startup: 'npm start' },
  resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
  variables: [],
};
const target = {
  id: 'new',
  key: manifest.id,
  version: '1.1.0',
  manifest,
  sourceType: 'OFFICIAL',
  isEnabled: true,
  approvalStatus: 'APPROVED',
  repositoryId: 'repo',
  repository: {
    isOfficial: true,
    url: TYRAVEX_EGGS_INDEX,
    status: 'ENABLED',
    archivedAt: null,
  },
};
const serviceRow = () => ({
  id: 'service-1',
  eggId: 'old',
  categoryId: 'discord',
  installStatus: 'DRAFT',
  eggConfiguration: null,
  egg: { ...target, id: 'old', version: '1.0.0' },
});

describe('Official Egg service assignments', () => {
  let db: ReturnType<typeof createDbFixture>;
  function createDbFixture() {
    return {
      $transaction: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'repo' }]),
      egg: { findUnique: jest.fn().mockResolvedValue(target) },
      service: {
        findMany: jest.fn().mockResolvedValue([{ id: 'service-1' }]),
        findUnique: jest.fn().mockResolvedValue(serviceRow()),
        update: jest.fn(),
      },
      job: { count: jest.fn().mockResolvedValue(0) },
      serviceScheduleRun: { count: jest.fn().mockResolvedValue(0) },
      serviceWorkspaceOperation: { count: jest.fn().mockResolvedValue(0) },
      adminAuditLog: { create: jest.fn() },
    };
  }
  let updates: EggServiceUpdateService;
  beforeEach(() => {
    db = createDbFixture();
    db.$transaction = jest.fn((fn: (tx: any) => unknown) => fn(db));
    updates = new EggServiceUpdateService(db as unknown as PrismaService);
  });
  it('updates a draft and records its original and target definitions', async () => {
    expect(await updates.apply(1, 'new')).toEqual({ updated: 1, skipped: [] });
    expect(db.service.update).toHaveBeenCalledWith({
      where: { id: 'service-1' },
      data: { eggId: 'new', dockerImage: 'node:22-alpine' },
    });
    expect(db.adminAuditLog.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          action: 'SERVICE_EGG_UPDATED',
          metadata: testMatch.objectContaining({
            previousEggId: 'old',
            eggId: 'new',
          }),
        }),
      }),
    );
  });
  it.each(['INSTALLING', 'FAILED'])(
    'preserves %s services',
    async (installStatus) => {
      db.service.findUnique.mockResolvedValue({
        ...serviceRow(),
        installStatus,
      });
      expect(await updates.apply(1, 'new')).toMatchObject({
        updated: 0,
        skipped: [{ reason: 'INSTALLATION_REQUIRES_REVIEW' }],
      });
      expect(db.service.update).not.toHaveBeenCalled();
    },
  );
  it('updates a compatible installed definition without changing its runtime image', async () => {
    db.service.findUnique.mockResolvedValue({
      ...serviceRow(),
      installStatus: 'INSTALLED',
      dockerImage: 'node:22-alpine',
    });
    expect(await updates.apply(1, 'new')).toEqual({ updated: 1, skipped: [] });
    expect(db.service.update).toHaveBeenCalledWith({
      where: { id: 'service-1' },
      data: { eggId: 'new' },
    });
    expect(db.serviceWorkspaceOperation.count).toHaveBeenCalledWith({
      where: testMatch.objectContaining({
        serviceId: 'service-1',
        operation: {
          notIn: testMatch.arrayContaining([
            'runtime.logs',
            'runtime.console',
            'minecraft.status.read',
          ]),
        },
        OR: testMatch.arrayContaining([
          { expiresAt: { gt: testMatch.any(Date) } },
        ]),
      }),
    });
  });
  it('requires a software plan when an installed Egg changes its image', async () => {
    db.service.findUnique.mockResolvedValue({
      ...serviceRow(),
      installStatus: 'INSTALLED',
    });
    db.egg.findUnique.mockResolvedValue({
      ...target,
      manifest: {
        ...manifest,
        runtime: { ...manifest.runtime, image: 'node:24-alpine' },
      },
    });
    expect(await updates.apply(1, 'new')).toMatchObject({
      updated: 0,
      skipped: [{ reason: 'CONFIGURATION_REQUIRES_REVIEW' }],
    });
    expect(db.service.update).not.toHaveBeenCalled();
  });
  it.each(['job', 'serviceScheduleRun', 'serviceWorkspaceOperation'] as const)(
    'preserves drafts reserved by %s',
    async (delegate) => {
      db[delegate].count.mockResolvedValue(1);
      expect(await updates.apply(1, 'new')).toMatchObject({
        updated: 0,
        skipped: [{ reason: 'SERVICE_OPERATION_ACTIVE' }],
      });
      expect(db.service.update).not.toHaveBeenCalled();
      if (delegate === 'serviceWorkspaceOperation')
        expect(db.serviceWorkspaceOperation.count).toHaveBeenCalledWith({
          where: {
            serviceId: 'service-1',
            status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
          },
        });
    },
  );
  it.each([
    { sourceType: 'COMMUNITY' },
    { isEnabled: false },
    {
      repository: {
        ...target.repository,
        url: 'https://example.com/registry.json',
      },
    },
    { repository: { ...target.repository, archivedAt: new Date() } },
  ])('rejects an unavailable or nonofficial target', async (override) => {
    db.egg.findUnique.mockResolvedValue({ ...target, ...override });
    await expect(updates.apply(1, 'new')).rejects.toThrow('Enable an Egg');
    expect(db.service.update).not.toHaveBeenCalled();
  });
  it('never downgrades or replaces an assignment changed during locking', async () => {
    db.service.findUnique.mockResolvedValue({
      ...serviceRow(),
      egg: { ...target, version: '2.0.0' },
    });
    expect(await updates.apply(1, 'new')).toEqual({ updated: 0, skipped: [] });
    expect(db.service.update).not.toHaveBeenCalled();
  });
  it('requires review when the target adds an unconfigured required variable', async () => {
    db.egg.findUnique.mockResolvedValue({
      ...target,
      manifest: {
        ...manifest,
        variables: [{ name: 'TOKEN', required: true, secret: true }],
      },
    });
    expect(await updates.apply(1, 'new')).toMatchObject({
      updated: 0,
      skipped: [{ reason: 'CONFIGURATION_REQUIRES_REVIEW' }],
    });
    expect(db.service.update).not.toHaveBeenCalled();
  });
});
