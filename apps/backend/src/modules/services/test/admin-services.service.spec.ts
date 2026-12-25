import { testMatch } from '@/common/test/matchers';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { AdminServicesService } from '../admin-services.service';

describe('Administrative draft service configuration', () => {
  const manifest = {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: 'sample',
    name: 'Sample',
    version: '1.0.0',
    category: 'server',
    runtime: { image: 'alpine:3.21', startup: 'echo test' },
    resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
  };
  const tx = {
    serviceMember: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    serviceCategory: { findUnique: jest.fn() },
    node: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    job: { findFirst: jest.fn() },
    egg: { findUnique: jest.fn() },
    adminAuditLog: { create: jest.fn() },
    serviceEggConfiguration: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
    },
    serviceDomain: { count: jest.fn() },
    nodePortReservation: { deleteMany: jest.fn() },
  };
  const prisma = {
    $transaction: (callback: (db: typeof tx) => unknown) => callback(tx),
  };
  const service = new AdminServicesService(prisma as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
    tx.serviceMember.findUnique.mockResolvedValue(null);
    tx.$queryRaw.mockResolvedValue([{ id: 'service-1' }]);
    tx.serviceCategory.findUnique.mockResolvedValue({
      id: 'category-1',
      key: 'server',
    });
    tx.node.findUnique.mockResolvedValue({ id: 'node-1' });
    tx.service.create.mockResolvedValue({ id: 'service-1' });
    tx.egg.findUnique.mockResolvedValue({
      id: 'egg-1',
      key: 'sample',
      version: '1.0.0',
      manifest,
      repositoryId: 'repository-1',
      isEnabled: true,
      approvalStatus: 'APPROVED',
      repository: { status: 'ENABLED' },
    });
  });
  it('checks the owner again under lock after an ownership transfer', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      userId: 99,
      installStatus: 'DRAFT',
    });
    await expect(
      service.save(
        7,
        { expectedUpdatedAt: '2026-11-15T10:00:00Z' },
        'service-1',
        { ownerId: 7 },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.service.update).not.toHaveBeenCalled();
  });
  it('does not fill or change administrator resource allocations during an owner save', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      name: 'Service',
      nodeId: null,
      eggId: 'egg-1',
      category: { key: 'server' },
      installStatus: 'DRAFT',
      memoryMb: null,
      cpuPercent: null,
      diskMb: null,
      updatedAt: new Date('2026-11-15T10:00:00Z'),
    });
    tx.user.findFirst.mockResolvedValue({ id: 7 });
    tx.service.update.mockResolvedValue({ id: 'service-1' });
    await service.save(
      7,
      { expectedUpdatedAt: '2026-11-15T10:00:00.000Z' },
      'service-1',
      { ownerId: 7 },
    );
    expect(tx.service.update).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          memoryMb: null,
          cpuPercent: null,
          diskMb: null,
        }),
      }),
    );
  });
  it('rejects privileged fields in owner-scoped writes', async () => {
    await expect(
      service.save(7, { memoryMb: 9999 }, 'service-1', { ownerId: 7 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.service.update).not.toHaveBeenCalled();
  });
  it('creates the draft and pins an approved compatible Egg with resource defaults', async () => {
    await service.save(42, {
      name: ' New service ',
      categoryKey: 'server',
      eggId: 'egg-1',
    });
    expect(tx.service.create).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          name: 'New service',
          eggId: 'egg-1',
          installStatus: 'DRAFT',
          userId: null,
          dockerImage: 'alpine:3.21',
          memoryMb: 512,
        }),
      }),
    );
    expect(tx.adminAuditLog.create).toHaveBeenCalledTimes(1);
  });
  it('rejects disabled Eggs before creating a service', async () => {
    tx.egg.findUnique.mockResolvedValue({
      repositoryId: 'repo',
      approvalStatus: 'PENDING',
      isEnabled: false,
      repository: { status: 'ENABLED' },
    });
    await expect(
      service.save(42, {
        name: 'Service',
        categoryKey: 'server',
        eggId: 'egg-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.service.create).not.toHaveBeenCalled();
  });
  it.each([
    ['first', '', false],
    ['first', 'second', true],
  ])(
    'clears credentials only when the effective profile changes: %s to %s',
    async (oldProfile, newProfile, clears) => {
      const catalog = {
        contractVersion: 2,
        workingDirectory: '/app',
        install: { mode: 'nodejs', packageManager: 'npm' },
        startup: { mode: 'npm-start' },
        versions: [],
        defaultProfile: 'first',
        profiles: ['first', 'second'].map((id) => ({
          id,
          name: id,
          startup: { mode: 'npm-start' },
        })),
      };
      tx.egg.findUnique.mockResolvedValue({
        id: 'egg-1',
        key: 'sample',
        version: '1.0.0',
        manifest: { ...manifest, catalog },
        repositoryId: 'repository-1',
        isEnabled: true,
        approvalStatus: 'APPROVED',
        repository: { status: 'ENABLED' },
      });
      tx.service.findUnique.mockResolvedValue({
        id: 'service-1',
        userId: 7,
        name: 'Service',
        eggId: 'egg-1',
        category: { key: 'server' },
        installStatus: 'DRAFT',
        memoryMb: 512,
        cpuPercent: 100,
        diskMb: 1024,
        eggConfiguration: { profileId: oldProfile },
        updatedAt: new Date('2026-11-15T10:00:00Z'),
      });
      tx.user.findFirst.mockResolvedValue({ id: 7 });
      tx.service.update.mockResolvedValue({ id: 'service-1' });
      await service.save(
        7,
        {
          expectedUpdatedAt: '2026-11-15T10:00:00.000Z',
          profileId: newProfile,
        },
        'service-1',
        { ownerId: 7 },
      );
      expect(tx.serviceEggConfiguration.updateMany).toHaveBeenCalledTimes(
        clears ? 1 : 0,
      );
      if (clears)
        expect(tx.serviceEggConfiguration.updateMany).toHaveBeenCalledWith({
          where: { serviceId: 'service-1' },
          data: { environmentEncrypted: null },
        });
    },
  );
  it('allows an owner to replace a compatible approved Egg without modifying resource allocations', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      name: 'Service',
      eggId: 'old-egg',
      category: { key: 'server' },
      installStatus: 'DRAFT',
      memoryMb: 256,
      cpuPercent: 50,
      diskMb: 512,
      updatedAt: new Date('2026-11-15T10:00:00Z'),
    });
    tx.user.findFirst.mockResolvedValue({ id: 7 });
    tx.service.update.mockResolvedValue({ id: 'service-1' });
    await service.save(
      7,
      { expectedUpdatedAt: '2026-11-15T10:00:00.000Z', eggId: 'egg-1' },
      'service-1',
      { ownerId: 7 },
    );
    expect(tx.service.update).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          eggId: 'egg-1',
          memoryMb: 256,
          cpuPercent: 50,
          diskMb: 512,
        }),
      }),
    );
    expect(tx.serviceEggConfiguration.deleteMany).toHaveBeenCalledWith({
      where: { serviceId: 'service-1' },
    });
  });
  it('rejects category mismatches and does not create partial drafts', async () => {
    await expect(
      service.save(42, {
        name: 'Bot',
        categoryKey: 'discord_bot',
        eggId: 'egg-1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.service.create).not.toHaveBeenCalled();
  });
  it('does not change configuration for installed services', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      installStatus: 'INSTALLED',
    });
    await expect(
      service.save(42, { name: 'Changed' }, 'service-1'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.service.update).not.toHaveBeenCalled();
  });
  it('rejects stale updates before making changes', async () => {
    tx.service.findUnique.mockResolvedValue({
      id: 'service-1',
      installStatus: 'DRAFT',
      updatedAt: new Date('2026-11-14T10:00:00Z'),
    });
    await expect(
      service.save(
        42,
        { name: 'Changed', expectedUpdatedAt: 'old-version' },
        'service-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.service.update).not.toHaveBeenCalled();
  });
});
