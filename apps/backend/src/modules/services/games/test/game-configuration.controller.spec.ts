import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import { GameConfigurationController } from '../game-configuration.controller';
import { resolveServiceAccess } from '../../access/service-access.service';
import { decryptServiceEnvironment } from '../../configuration/service-environment.crypto';

jest.mock('../../access/service-access.service', () => ({
  resolveServiceAccess: jest.fn(),
}));
jest.mock('../../configuration/service-environment.crypto', () => ({
  decryptServiceEnvironment: jest.fn(),
}));

describe('Native game configuration access and secret projection', () => {
  const service = { findUniqueOrThrow: jest.fn() };
  const controller = new GameConfigurationController({
    service,
  } as unknown as PrismaService);
  const request = { user: { id: 4 } };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(resolveServiceAccess).mockResolvedValue({
      serviceId: 's1',
      ownerId: 1,
      isOwner: false,
      permissions: ['service:environment:view'],
    });
    service.findUniqueOrThrow.mockResolvedValue({
      egg: { key: 'tyravex.barotrauma.vanilla' },
      eggConfiguration: { environmentEncrypted: 'opaque-ciphertext' },
    });
    jest.mocked(decryptServiceEnvironment).mockReturnValue({
      SERVER_NAME: 'Friends',
      SERVER_PASSWORD: 'private-test-secret',
      CUSTOM_TOKEN: 'another-private-test-secret',
    });
  });

  it('returns only declared public values and secret presence for a reader', async () => {
    const result = await controller.get(request, 's1');
    expect(result).toEqual({
      values: { SERVER_NAME: 'Friends', MAX_PLAYERS: '16' },
      passwordConfigured: true,
      secretPresence: { SERVER_PASSWORD: true },
      isOwner: false,
      canManage: false,
    });
    expect(JSON.stringify(result)).not.toContain('private-test-secret');
  });

  it('does not fetch or decrypt configuration without the view permission', async () => {
    jest
      .mocked(resolveServiceAccess)
      .mockRejectedValue(new ForbiddenException());
    await expect(controller.get(request, 's1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(service.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(decryptServiceEnvironment).not.toHaveBeenCalled();
  });

  it('projects only the presence of the owner Klei token', async () => {
    service.findUniqueOrThrow.mockResolvedValue({
      egg: { key: 'tyravex.dontstarvetogether.vanilla' },
      eggConfiguration: { environmentEncrypted: 'opaque-ciphertext' },
    });
    jest.mocked(decryptServiceEnvironment).mockReturnValue({
      SERVER_NAME: 'Friends',
      CLUSTER_TOKEN: 'dummy-private-token',
      CUSTOM_TOKEN: 'never-returned',
    });
    const result = await controller.get(request, 's1');
    expect(result.secretPresence).toEqual({ CLUSTER_TOKEN: true });
    expect(result.values).toEqual({
      SERVER_NAME: 'Friends',
      MAX_PLAYERS: '6',
      LAN_ONLY: 'true',
    });
    expect(JSON.stringify(result)).not.toContain('dummy-private-token');
    expect(JSON.stringify(result)).not.toContain('CUSTOM_TOKEN');
  });

  it('projects the native archive server key as presence without returning its value', async () => {
    service.findUniqueOrThrow.mockResolvedValue({
      egg: { key: 'tyravex.assaultcube.vanilla' },
      eggConfiguration: { environmentEncrypted: 'opaque-ciphertext' },
    });
    jest.mocked(decryptServiceEnvironment).mockReturnValue({
      SERVER_NAME: 'Friends',
      LAN_ONLY: 'false',
      SERVER_KEY: 'ab'.repeat(32),
      CUSTOM_TOKEN: 'never-returned',
    });
    const result = await controller.get(request, 's1');
    expect(result.secretPresence).toEqual({ SERVER_KEY: true });
    expect(result.values).toEqual({
      SERVER_NAME: 'Friends',
      MAX_PLAYERS: '8',
      LAN_ONLY: 'false',
    });
    expect(JSON.stringify(result)).not.toContain('ab'.repeat(32));
    expect(JSON.stringify(result)).not.toContain('CUSTOM_TOKEN');
  });

  it('projects public recipe defaults without exposing unrelated values', async () => {
    service.findUniqueOrThrow.mockResolvedValue({
      egg: { key: 'tyravex.palworld.vanilla' },
    });
    const result = await controller.get(request, 's1');
    expect(result.values).toEqual({
      SERVER_NAME: 'Friends',
      MAX_PLAYERS: '16',
    });
    expect(result.passwordConfigured).toBe(false);
  });

  it('withholds the response when access is revoked during the configuration read', async () => {
    jest
      .mocked(resolveServiceAccess)
      .mockResolvedValueOnce({
        serviceId: 's1',
        ownerId: 1,
        isOwner: false,
        permissions: ['service:environment:view'],
      })
      .mockRejectedValueOnce(new ForbiddenException());
    await expect(controller.get(request, 's1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects unknown recipes rather than returning their environment', async () => {
    service.findUniqueOrThrow.mockResolvedValue({
      egg: { key: 'unreviewed.game' },
    });
    await expect(controller.get(request, 's1')).rejects.toThrow(
      'GAME_RECIPE_UNSUPPORTED',
    );
    expect(decryptServiceEnvironment).not.toHaveBeenCalled();
  });
});
