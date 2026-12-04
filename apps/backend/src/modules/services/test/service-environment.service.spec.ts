import { ServiceEnvironmentService } from '../configuration/service-environment.service';
import {
  encryptServiceEnvironment,
  decryptServiceEnvironment,
} from '../configuration/service-environment.crypto';
import { PrismaService } from '@/prisma/prisma.service';

describe('Service environment storage boundaries', () => {
  const originalKey = process.env.SERVICE_ENVIRONMENT_KEY;
  const manifest = {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: 'bot',
    name: 'Bot',
    version: '1.0.0',
    category: 'discord_bot',
    runtime: { image: 'node:22', startup: 'npm start' },
    resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
    variables: [{ name: 'TOKEN', required: true, secret: true }],
  };
  const db = {
    serviceMember: { findUnique: jest.fn() },
    service: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    serviceEggConfiguration: { upsert: jest.fn() },
    adminAuditLog: { create: jest.fn() },
    $queryRaw: jest.fn(),
    job: { findFirst: jest.fn() },
  };
  const prisma = {
    ...db,
    $transaction: (callback: (tx: typeof db) => unknown) => callback(db),
  };
  const environment = new ServiceEnvironmentService(
    prisma as unknown as PrismaService,
  );
  const encryptedUpdate = () => {
    const [request] = db.serviceEggConfiguration.upsert.mock.calls[0] as [
      { update: { environmentEncrypted: string } },
    ];
    return request.update.environmentEncrypted;
  };
  beforeEach(() => {
    jest.resetAllMocks();
    db.serviceMember.findUnique.mockResolvedValue(null);
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
    db.service.findUnique.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      installStatus: 'DRAFT',
      egg: { manifest },
      eggConfiguration: null,
    });
  });
  afterAll(() => {
    if (originalKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = originalKey;
  });
  it('returns owner declarations and configured names without secret values', async () => {
    db.service.findFirst.mockResolvedValue({
      userId: 7,
      installStatus: 'DRAFT',
      egg: { manifest },
      eggConfiguration: {
        environmentEncrypted: encryptServiceEnvironment('service-1', {
          TOKEN: 'owner-private-token',
        }),
      },
    });
    const result = await environment.ownedMetadata(7, 'service-1');
    expect(db.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'service-1' } }),
    );
    expect(result).toEqual({
      variables: manifest.variables.map((variable) => ({
        ...variable,
        origin: 'egg',
      })),
      stored: ['TOKEN'],
      configured: ['TOKEN'],
      required: ['TOKEN'],
      missing: [],
      editable: true,
    });
    expect(JSON.stringify(result)).not.toMatch(
      /owner-private-token|environmentEncrypted/,
    );
  });
  it('checks ownership under the write lock and rejects a transferred service', async () => {
    await expect(
      environment.updateOwned(8, 'service-1', { TOKEN: 'replacement' }),
    ).rejects.toThrow('Service not found');
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.serviceEggConfiguration.upsert).not.toHaveBeenCalled();
  });
  it('lets the owner replace a declared secret without administrative permission', async () => {
    await expect(
      environment.updateOwned(7, 'service-1', { TOKEN: 'owner-private-token' }),
    ).resolves.toEqual({ configured: ['TOKEN'] });
    expect(decryptServiceEnvironment('service-1', encryptedUpdate())).toEqual({
      TOKEN: 'owner-private-token',
    });
  });
  it('blocks owner writes while an installation is active', async () => {
    db.job.findFirst.mockResolvedValue({ id: 'active-install' });
    await expect(
      environment.updateOwned(7, 'service-1', { TOKEN: 'replacement' }),
    ).rejects.toThrow('locked');
    expect(db.serviceEggConfiguration.upsert).not.toHaveBeenCalled();
  });
  it('does not read configuration metadata for another owner', async () => {
    db.service.findFirst.mockResolvedValue(null);
    await expect(environment.ownedMetadata(8, 'service-1')).rejects.toThrow(
      'Service not found',
    );
    expect(db.job.findFirst).not.toHaveBeenCalled();
  });
  it('returns configured names without returning ciphertext or secret values', async () => {
    db.service.findUnique.mockResolvedValue({
      egg: { manifest },
      eggConfiguration: {
        environmentEncrypted: encryptServiceEnvironment('service-1', {
          TOKEN: 'secret-token',
        }),
      },
    });
    const metadata = await environment.metadata('service-1');
    expect(metadata).toMatchObject({
      configured: ['TOKEN'],
      required: ['TOKEN'],
      missing: [],
    });
    expect(JSON.stringify(metadata)).not.toContain('secret-token');
  });
  it('encrypts before persistence and audits names only', async () => {
    expect(
      await environment.update(42, 'service-1', { TOKEN: 'secret-token' }),
    ).toEqual({ configured: ['TOKEN'] });
    expect(decryptServiceEnvironment('service-1', encryptedUpdate())).toEqual({
      TOKEN: 'secret-token',
    });
    expect(JSON.stringify(db.adminAuditLog.create.mock.calls)).not.toContain(
      'secret-token',
    );
    expect(
      JSON.stringify(db.serviceEggConfiguration.upsert.mock.calls),
    ).not.toContain('secret-token');
  });
  it('rejects undeclared variables and writes nothing', async () => {
    await expect(
      environment.update(42, 'service-1', {
        NODE_OPTIONS: '--require /evil.js',
      }),
    ).rejects.toThrow();
    expect(db.serviceEggConfiguration.upsert).not.toHaveBeenCalled();
  });
  it('removes values only through explicit null updates and preserves untouched values', async () => {
    db.service.findUnique.mockResolvedValue({
      installStatus: 'DRAFT',
      egg: { manifest },
      eggConfiguration: {
        environmentEncrypted: encryptServiceEnvironment('service-1', {
          TOKEN: 'secret-token',
        }),
      },
    });
    expect(await environment.update(42, 'service-1', {})).toEqual({
      configured: ['TOKEN'],
    });
    expect(await environment.update(42, 'service-1', { TOKEN: null })).toEqual({
      configured: [],
    });
  });
  it('requires an Egg before changing an installed environment', async () => {
    db.service.findUnique.mockResolvedValue({ installStatus: 'INSTALLED' });
    await expect(
      environment.update(42, 'service-1', { TOKEN: 'secret-token' }),
    ).rejects.toThrow();
    expect(db.serviceEggConfiguration.upsert).not.toHaveBeenCalled();
  });
  it('allows custom application variables after installation without exposing saved values', async () => {
    db.service.findUnique.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      installStatus: 'INSTALLED',
      egg: { manifest },
      eggConfiguration: null,
    });
    expect(
      await environment.updateOwned(7, 'service-1', {
        BOT_MODE: 'development',
      }),
    ).toEqual({ configured: ['BOT_MODE'] });
    expect(decryptServiceEnvironment('service-1', encryptedUpdate())).toEqual({
      BOT_MODE: 'development',
    });
    expect(JSON.stringify(db.adminAuditLog.create.mock.calls)).not.toContain(
      'development',
    );
  });
  it('distinguishes stored empty values and custom variables without disclosing their contents', async () => {
    const data = {
      id: 'service-1',
      userId: 7,
      installStatus: 'INSTALLED',
      egg: { manifest },
      eggConfiguration: {
        environmentEncrypted: encryptServiceEnvironment('service-1', {
          TOKEN: '',
          BOT_MODE: 'private-custom-value',
        }),
      },
    };
    db.service.findUnique.mockResolvedValue(data);
    db.service.findFirst.mockResolvedValue(data);
    for (const result of [
      await environment.metadata('service-1'),
      await environment.ownedMetadata(7, 'service-1'),
    ]) {
      expect(result.stored).toEqual(['TOKEN', 'BOT_MODE']);
      expect(result.configured).toEqual(['BOT_MODE']);
      expect(result.missing).toEqual(['TOKEN']);
      expect(result.variables).toContainEqual({
        name: 'BOT_MODE',
        origin: 'custom',
        required: false,
        secret: true,
      });
      expect(result.sourceFileReadable).toBe(true);
      expect(JSON.stringify(result)).not.toMatch(
        /private-custom-value|environmentEncrypted/,
      );
    }
  });
  it.each([
    'PATH',
    'HOME',
    'LD_PRELOAD',
    'DYLD_INSERT_LIBRARIES',
    'BASH_ENV',
    'TYRAVEX_INTERNAL',
  ])('rejects reserved custom key %s', async (key) => {
    await expect(
      environment.updateOwned(7, 'service-1', { [key]: 'override' }),
    ).rejects.toThrow();
    expect(db.serviceEggConfiguration.upsert).not.toHaveBeenCalled();
  });
});
