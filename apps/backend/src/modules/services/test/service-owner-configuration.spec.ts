import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AdminServicesService } from '../admin-services.service';
import { ServiceOwnerConfigurationService } from '../configuration/service-owner-configuration.service';

describe('Owner configuration data', () => {
  const prisma = { service: { findFirst: jest.fn() } };
  const admin = { save: jest.fn() };
  const service = new ServiceOwnerConfigurationService(
    prisma as unknown as PrismaService,
    admin as unknown as AdminServicesService,
  );
  const snapshot = {
    id: 'service-1',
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
  });
  it('selects public project fields without environment ciphertext and scopes reads to the owner', async () => {
    const result = await service.get(7, 'service-1');
    expect(result.editable).toBe(true);
    expect(result.egg).not.toHaveProperty('manifest');
    const query = prisma.service.findFirst.mock.calls[0][0];
    expect(query.where).toEqual({ id: 'service-1', userId: 7 });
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
});
