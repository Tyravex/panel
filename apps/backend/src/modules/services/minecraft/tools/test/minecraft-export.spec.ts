import type { Response } from 'express';
import { streamMinecraftExport } from '../minecraft-export';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ServiceWorkspaceBroker } from '../../../workspace/service-workspace.broker';

jest.mock('../../../configuration/service-environment.crypto', () => ({
  decryptServiceEnvironment: () => ({
    payload: JSON.stringify({
      data: {
        downloadPath:
          '/.tyravex-world-exports/00000000-0000-0000-0000-000000000001.zip',
      },
    }),
  }),
}));

describe('Minecraft export streaming access', () => {
  const all = [
    'service:view',
    'service:minecraft:worlds:view',
    'service:files:read',
    'service:files:secrets',
  ];
  let permissions: string[];
  const db = {
    service: { findUnique: jest.fn().mockResolvedValue({ userId: 7 }) },
    serviceMember: {
      findUnique: jest
        .fn()
        .mockImplementation(() => ({ permissions, user: { isActive: true } })),
    },
    serviceWorkspaceOperation: {
      findFirst: jest.fn().mockResolvedValue({ resultEncrypted: 'opaque' }),
    },
  };
  const response = {
    destroyed: false,
    type: jest.fn().mockReturnThis(),
    attachment: jest.fn().mockReturnThis(),
    setHeader: jest.fn(),
    write: jest.fn().mockReturnValue(true),
    end: jest.fn(),
  };
  const execute = jest.fn();
  const download = () =>
    streamMinecraftExport(
      db as unknown as PrismaService,
      { execute } as unknown as ServiceWorkspaceBroker,
      8,
      's',
      'operation',
      response as unknown as Response,
      false,
    );
  const chunk = {
    contentBase64: Buffer.from('A').toString('base64'),
    revision: 'a'.repeat(64),
    bytes: 1,
  };
  beforeEach(() => {
    jest.clearAllMocks();
    permissions = [...all];
    execute.mockResolvedValue(chunk);
  });
  it('streams a completed world export with explicit module and secret-safe file reads', async () => {
    await download();
    expect(response.write).toHaveBeenCalledWith(Buffer.from('A'));
    expect(response.end).toHaveBeenCalled();
  });
  it.each(['service:minecraft:worlds:view', 'service:files:secrets'])(
    'does not dispatch a download without %s',
    async (grant) => {
      permissions = all.filter((value) => value !== grant);
      await expect(download()).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
      expect(execute).not.toHaveBeenCalled();
      expect(response.write).not.toHaveBeenCalled();
    },
  );
  it.each(['service:minecraft:worlds:view', 'service:files:secrets'])(
    'does not publish an in-flight chunk after %s is revoked',
    async (grant) => {
      execute.mockImplementationOnce(() => {
        permissions = all.filter((value) => value !== grant);
        return Promise.resolve(chunk);
      });
      await expect(download()).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
      expect(execute).toHaveBeenCalledTimes(1);
      expect(response.setHeader).not.toHaveBeenCalled();
      expect(response.write).not.toHaveBeenCalled();
    },
  );
});
