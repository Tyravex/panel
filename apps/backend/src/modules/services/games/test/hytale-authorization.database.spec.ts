import { randomUUID } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { SerialPrismaPg } from '@/prisma/serial-prisma-pg';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { HytaleAuthorizationService } from '../hytale/hytale-authorization.service';
import { HytaleOAuthClient } from '../hytale/hytale-oauth.client';
import {
  decryptServiceEnvironment,
  encryptServiceEnvironment,
} from '../../configuration/service-environment.crypto';
import { AgentEnvironmentService } from '../../configuration/agent-environment.service';

const url = requireIntegrationDatabase();
describe('Hytale authorization ownership and durable state on PostgreSQL', () => {
  jest.setTimeout(30000);
  const db = new PrismaClient({
    adapter: new SerialPrismaPg({ connectionString: url }),
  });
  const marker = randomUUID();
  const oauth = {
    begin: jest.fn(),
    poll: jest.fn(),
    refresh: jest.fn(),
    profiles: jest.fn(),
    session: jest.fn(),
  };
  let service: HytaleAuthorizationService,
    owner: number,
    stranger: number,
    id: string,
    eggId: string,
    categoryId: string,
    repositoryId: string;
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY;
  beforeAll(async () => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
    const users = await Promise.all(
      ['owner', 'stranger'].map((name) =>
        db.user.create({
          data: {
            username: `${name}-${marker}`,
            email: `${name}-${marker}@example.invalid`,
            password: 'test-only',
          },
        }),
      ),
    );
    [owner, stranger] = users.map((user) => user.id);
    categoryId = (
      await db.serviceCategory.create({
        data: { key: `hytale-${marker}`, name: 'Test game' },
      })
    ).id;
    repositoryId = (
      await db.eggRepository.create({
        data: {
          name: 'Test Hytale',
          url: `https://example.invalid/${marker}/registry.json`,
          status: 'ENABLED',
        },
      })
    ).id;
    eggId = (
      await db.egg.create({
        data: {
          key: 'tyravex.hytale.vanilla',
          name: 'Hytale test',
          version: `test-${marker}`,
          manifest: {},
          isEnabled: true,
          repositoryId,
        },
      })
    ).id;
    id = (
      await db.service.create({
        data: { name: `Hytale ${marker}`, userId: owner, categoryId, eggId },
      })
    ).id;
    service = new HytaleAuthorizationService(
      db as never,
      oauth as unknown as HytaleOAuthClient,
    );
  });
  beforeEach(async () => {
    jest.clearAllMocks();
    await db.service.update({ where: { id }, data: { userId: owner } });
    await db.serviceGameAuthorization.deleteMany({ where: { serviceId: id } });
    oauth.begin.mockResolvedValue({
      deviceCode: 'private-device',
      userCode: 'TEST-CODE',
      verificationUri: 'https://accounts.hytale.com/device',
      interval: 5,
      expiresAt: new Date(Date.now() + 300000),
    });
    oauth.poll.mockResolvedValue({
      access_token: 'private-access',
      refresh_token: 'private-refresh',
      expires_in: 3600,
    });
    oauth.profiles.mockResolvedValue({
      profiles: [{ uuid: marker, username: 'test-profile' }],
    });
    oauth.session.mockResolvedValue({
      sessionToken: 'private-game-session',
      identityToken: 'private-identity',
    });
  });
  afterAll(async () => {
    try {
      await db.adminAuditLog.deleteMany({ where: { targetId: id } });
      await db.service.deleteMany({ where: { id } });
      await db.egg.deleteMany({ where: { id: eggId } });
      await db.eggRepository.deleteMany({ where: { id: repositoryId } });
      await db.serviceCategory.deleteMany({ where: { id: categoryId } });
      await db.user.deleteMany({ where: { id: { in: [owner, stranger] } } });
    } finally {
      if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
      else process.env.SERVICE_ENVIRONMENT_KEY = oldKey;
      await db.$disconnect();
    }
  });
  const expirePoll = () =>
    db.serviceGameAuthorization.updateMany({
      where: { serviceId: id },
      data: { pollAfter: new Date(0) },
    });
  it('rejects another account before contacting the provider', async () => {
    await expect(service.begin(stranger, id, 'download')).rejects.toThrow(
      'HYTALE_OWNER_REQUIRED',
    );
    await expect(service.status(stranger, id)).rejects.toThrow(
      'HYTALE_OWNER_REQUIRED',
    );
    expect(oauth.begin).not.toHaveBeenCalled();
  });
  it('serializes concurrent device starts and returns only the browser code', async () => {
    const results = await Promise.all([
      service.begin(owner, id, 'download'),
      service.begin(owner, id, 'download'),
    ]);
    expect(oauth.begin).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(results)).not.toContain('private-device');
    const row = await db.serviceGameAuthorization.findFirstOrThrow({
      where: { serviceId: id },
    });
    expect(row.flowEncrypted).not.toContain('private-device');
    await service.poll(owner, id, 'download');
    expect(oauth.poll).not.toHaveBeenCalled();
  });
  it('persists tokens privately and sends only bounded downloader credentials to an exact command', async () => {
    await service.begin(owner, id, 'download');
    await expirePoll();
    const result = await service.poll(owner, id, 'download');
    expect(result.connected).toBe(true);
    expect(JSON.stringify(result)).not.toContain('private-');
    const row = await db.serviceGameAuthorization.findFirstOrThrow({
      where: { serviceId: id },
    });
    expect(row.credentialsEncrypted).not.toContain('private-');
    expect(
      decryptServiceEnvironment(
        `hytale:download:${id}`,
        row.credentialsEncrypted,
      ).refreshToken,
    ).toBe('private-refresh');
    const values = await db.$transaction((tx) =>
      service.environment(tx, id, owner, true),
    );
    const credentials = JSON.parse(values.HYTALE_DOWNLOAD_CREDENTIALS!) as {
      access_token: unknown;
      expires_at: unknown;
    };
    expect(credentials.access_token).toBe('private-access');
    expect(Number.isInteger(credentials.expires_at)).toBe(true);
    expect(JSON.stringify(values)).not.toContain('private-refresh');
    expect(JSON.stringify(await service.status(owner, id))).not.toContain(
      'private-',
    );
  });
  it('requires explicit selection of an owned profile and never reuses a transferred owner token', async () => {
    await service.begin(owner, id, 'server');
    await expirePoll();
    expect((await service.poll(owner, id, 'server')).connected).toBe(false);
    await expect(
      service.selectProfile(owner, id, randomUUID()),
    ).rejects.toThrow('HYTALE_PROFILE_INVALID');
    expect((await service.selectProfile(owner, id, marker)).connected).toBe(
      true,
    );
    const values = await db.$transaction((tx) =>
      service.environment(tx, id, owner, false),
    );
    expect(values).toEqual({
      HYTALE_SERVER_SESSION_TOKEN: 'private-game-session',
      HYTALE_SERVER_IDENTITY_TOKEN: 'private-identity',
    });
    await db.service.update({ where: { id }, data: { userId: stranger } });
    expect(
      (await service.status(stranger, id)).every(
        (row) => !row.connected && !row.pending,
      ),
    ).toBe(true);
    await expect(
      db.$transaction((tx) => service.environment(tx, id, stranger, false)),
    ).rejects.toThrow('HYTALE_AUTHORIZATION_REQUIRED');
  });
  it('backs off pending responses, rejects expired codes and deletes only the selected authorization', async () => {
    await service.begin(owner, id, 'server');
    await expirePoll();
    oauth.poll.mockResolvedValueOnce({ error: 'slow_down' });
    expect(
      (await service.poll(owner, id, 'server')).pending?.intervalSeconds,
    ).toBe(10);
    await db.serviceGameAuthorization.updateMany({
      where: { serviceId: id },
      data: { flowExpiresAt: new Date(0) },
    });
    await expect(service.poll(owner, id, 'server')).rejects.toThrow(
      'HYTALE_CODE_EXPIRED',
    );
    await service.begin(owner, id, 'download');
    await service.disconnect(owner, id, 'server');
    expect(
      await db.serviceGameAuthorization.count({
        where: { serviceId: id, purpose: 'download' },
      }),
    ).toBe(1);
  });
  it('commits a rotated refresh token even when subsequent game-session creation fails', async () => {
    await service.begin(owner, id, 'server');
    await expirePoll();
    await service.poll(owner, id, 'server');
    await service.selectProfile(owner, id, marker);
    await db.serviceGameAuthorization.update({
      where: { serviceId_purpose: { serviceId: id, purpose: 'server' } },
      data: {
        credentialsEncrypted: encryptServiceEnvironment(`hytale:server:${id}`, {
          accessToken: 'expired-access',
          refreshToken: 'private-refresh',
          expiresAt: '0',
          profileId: marker,
        }),
      },
    });
    oauth.refresh.mockResolvedValue({
      access_token: 'rotated-access',
      refresh_token: 'rotated-refresh',
      expires_in: 3600,
    });
    oauth.session.mockRejectedValue(
      new ServiceUnavailableException('HYTALE_PROVIDER_UNAVAILABLE'),
    );
    // Keep the real PostgreSQL transaction and grant rows, stubbing only the exact transport reservation.
    const bridge = {
      $transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        db.$transaction((tx) =>
          callback({
            ...tx,
            agentCommand: {
              findUnique: () =>
                Promise.resolve({
                  nodeId: 'test-node',
                  sessionId: 'test-session',
                  operation: 'service.start',
                  status: 'ACCEPTED',
                  serviceId: id,
                  jobId: 'test-job',
                  job: {
                    type: 'START',
                    status: 'RUNNING',
                    serviceId: id,
                    createdAt: new Date(),
                    installConfig: {
                      nodeId: 'test-node',
                      egg: { id: eggId, key: 'tyravex.hytale.vanilla' },
                      variables: [],
                    },
                  },
                }),
            },
            service: {
              findUnique: () =>
                Promise.resolve({
                  id,
                  nodeId: 'test-node',
                  eggId,
                  userId: owner,
                }),
            },
          }),
        ),
    };
    const delivery = new AgentEnvironmentService(
      bridge as never,
      { authenticateNode: () => Promise.resolve(true) } as never,
      { isCurrentNodeSession: () => true } as never,
      service,
    );
    await expect(
      delivery.deliver(
        'test-node',
        'test-token',
        'test-command',
        'test-session',
      ),
    ).rejects.toThrow('HYTALE_PROVIDER_UNAVAILABLE');
    const row = await db.serviceGameAuthorization.findUniqueOrThrow({
      where: { serviceId_purpose: { serviceId: id, purpose: 'server' } },
    });
    expect(
      decryptServiceEnvironment(`hytale:server:${id}`, row.credentialsEncrypted)
        .refreshToken,
    ).toBe('rotated-refresh');
    expect(row.credentialsEncrypted).not.toContain('rotated-refresh');
  });
});
