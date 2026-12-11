import { NotFoundException } from '@nestjs/common';

import { PluginsService } from '../plugins.service';
import { userLastSeenManifest } from '@/plugins/user-last-seen/manifest';

describe('PluginsService admin registry', () => {
  const plugin = {
    id: 'example.plugin',
    type: 'LANGUAGE',
    version: '1.0.0',
    status: 'INSTALLED',
    sourceRepository: null,
    installedAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  };

  const findMany = jest.fn();
  const findUnique = jest.fn();

  const prisma = {
    plugin: {
      findMany,
      findUnique,
    },
  };

  const service = new PluginsService(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists safe plugin metadata without exposing internal filesystem paths', async () => {
    findMany.mockResolvedValue([plugin]);

    await expect(service.listForAdmin()).resolves.toEqual([plugin]);

    expect(findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        type: true,
        version: true,
        status: true,
        sourceRepository: true,
        installedAt: true,
        updatedAt: true,
        storagePath: true,
      },
      orderBy: {
        installedAt: 'desc',
      },
    });
  });

  it('returns safe metadata for an existing plugin', async () => {
    findUnique.mockResolvedValue(plugin);

    await expect(service.getForAdmin('example.plugin')).resolves.toEqual(
      plugin,
    );

    expect(findUnique).toHaveBeenCalledWith({
      where: {
        id: 'example.plugin',
      },
      select: {
        id: true,
        type: true,
        version: true,
        status: true,
        sourceRepository: true,
        installedAt: true,
        updatedAt: true,
        storagePath: true,
      },
    });
  });

  it('throws 404 when the plugin does not exist', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.getForAdmin('missing.plugin')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it('adds known display text to actual registry rows without creating synthetic installed records or leaking paths', async () => {
    const registered = {
      ...plugin,
      id: 'tyravex.user-last-seen',
      version: userLastSeenManifest.version,
      type: 'INTEGRATION',
      status: 'DISABLED',
      storagePath: 'native/tyravex.user-last-seen',
    };
    findMany.mockResolvedValue([registered]);
    const result = await service.listForAdmin();
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: registered.id,
      status: 'DISABLED',
      version: userLastSeenManifest.version,
      presentation: userLastSeenManifest.presentation,
    });
    expect(result[0]).not.toHaveProperty('storagePath');
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findUnique).not.toHaveBeenCalled();
    findUnique.mockResolvedValue(registered);
    expect(await service.getForAdmin(registered.id)).toEqual(result[0]);
  });
  it('does not present locally compiled plugins as installed when there are no database records', async () => {
    findMany.mockResolvedValue([]);
    expect(await service.listForAdmin()).toEqual([]);
  });
});
