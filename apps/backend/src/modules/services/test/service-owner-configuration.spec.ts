import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AdminServicesService } from '../admin-services.service';
import { ServiceOwnerConfigurationService } from '../configuration/service-owner-configuration.service';

describe('Owner configuration data', () => {
  const prisma = {
    service: { findFirst: jest.fn(), findUnique: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
  };
  const admin = { save: jest.fn() };
  const service = new ServiceOwnerConfigurationService(
    prisma as unknown as PrismaService,
    admin as unknown as AdminServicesService,
  );
  const snapshot = {
    id: 'service-1',
    name: 'Service',
    description: 'Private description',
    dockerImage: 'private/image:tag',
    node: { id: 'node-private', name: 'Private node' },
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 1024,
    category: { key: 'discord_bot', name: 'Discord' },
    installStatus: 'DRAFT',
    updatedAt: new Date(),
    jobs: [],
    egg: {
      id: 'egg-1',
      key: 'example.bot',
      name: 'Bot',
      version: '1.0.0',
      manifest: { catalog: null, variables: [] },
    },
    eggConfiguration: {
      projectRepositoryUrl: 'https://github.com/example/bot.git',
      projectRef: 'main',
      projectSubdirectory: '.',
    },
  };
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.service.findFirst.mockResolvedValue(snapshot);
    prisma.service.findUnique.mockResolvedValue({ userId: 7 });
    prisma.serviceMember.findUnique.mockResolvedValue(null);
  });
  it('selects public project fields without environment ciphertext and scopes reads to the owner', async () => {
    const result = await service.get(7, 'service-1');
    expect(result.editable).toBe(true);
    expect(result.egg).not.toHaveProperty('manifest');
    const [query] = prisma.service.findFirst.mock.calls[0] as [
      {
        where: unknown;
        select: { eggConfiguration: { select: Record<string, unknown> } };
      },
    ];
    expect(query.where).toEqual({ id: 'service-1' });
    expect(query.select.eggConfiguration.select).not.toHaveProperty(
      'environmentEncrypted',
    );
  });
  it('rejects a foreign service before any remote resolution or write', async () => {
    prisma.service.findFirst.mockResolvedValue(null);
    await expect(
      service.update(8, 'service-1', {
        expectedUpdatedAt: '2026-11-15T10:00:00Z',
        projectRepositoryUrl: 'https://github.com/example/bot',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(admin.save).not.toHaveBeenCalled();
  });
  it('passes only allowed fields with a transactional owner scope', async () => {
    await service.update(7, 'service-1', {
      expectedUpdatedAt: '2026-11-15T10:00:00Z',
      projectSubdirectory: 'bot',
    });
    expect(admin.save).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        projectRepositoryUrl: 'https://github.com/example/bot.git',
        projectSubdirectory: 'bot',
      }),
      'service-1',
      { ownerId: 7 },
    );
  });
  const member = (permissions: string[]) => ({
    permissions: ['service:view', ...permissions],
    user: { isActive: true },
  });
  it('rejects basic-only members before loading any configuration', async () => {
    prisma.serviceMember.findUnique.mockResolvedValue(member([]));
    await expect(service.get(8, 'service-1')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    await expect(service.software(8, 'service-1')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    expect(prisma.service.findFirst).not.toHaveBeenCalled();
  });
  it('returns only general settings and does not query other domains for a settings reader', async () => {
    prisma.serviceMember.findUnique.mockResolvedValue(
      member(['service:settings:view']),
    );
    const result = await service.get(8, 'service-1');
    expect(result.description).toBe(snapshot.description);
    expect(result.editable).toBe(false);
    for (const key of [
      'dockerImage',
      'egg',
      'eggConfiguration',
      'node',
      'memoryMb',
      'cpuPercent',
      'diskMb',
    ])
      expect(result).not.toHaveProperty(key);
    const [query] = prisma.service.findFirst.mock.calls[0] as [
      {
        select: Record<string, unknown>;
      },
    ];
    for (const key of [
      'dockerImage',
      'egg',
      'eggConfiguration',
      'node',
      'memoryMb',
      'cpuPercent',
      'diskMb',
      'jobs',
    ])
      expect(query.select[key]).toBe(false);
  });
  it('keeps software setup independent from general settings and does not disclose environment values', async () => {
    prisma.serviceMember.findUnique.mockResolvedValue(
      member(['service:software:view']),
    );
    await expect(service.get(8, 'service-1')).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    const result = await service.software(8, 'service-1');
    expect(result.egg?.version).toBe('1.0.0');
    expect(result.eggConfiguration?.projectRef).toBe('main');
    expect(result).not.toHaveProperty('description');
    expect(result).not.toHaveProperty('node');
    expect(result).not.toHaveProperty('memoryMb');
    expect(result.editable).toBe(false);
    await expect(
      service.update(8, 'service-1', {
        expectedUpdatedAt: snapshot.updatedAt.toISOString(),
      }),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
    expect(admin.save).not.toHaveBeenCalled();
  });
  it('rechecks all projected grants after the data read', async () => {
    prisma.serviceMember.findUnique
      .mockResolvedValueOnce(
        member([
          'service:settings:view',
          'service:software:view',
          'service:resources:view',
          'service:network:view',
        ]),
      )
      .mockResolvedValue(member(['service:settings:view']));
    const result = await service.get(8, 'service-1');
    expect(result.description).toBe(snapshot.description);
    for (const key of [
      'dockerImage',
      'egg',
      'eggConfiguration',
      'node',
      'memoryMb',
    ])
      expect(result).not.toHaveProperty(key);
  });
});
