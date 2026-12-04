import { randomUUID } from 'node:crypto';
import { PrismaClient, type Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { EggServiceUpdateService } from '../egg-service-update.service';
import { TYRAVEX_EGGS_INDEX } from '../egg-source';

const url = requireIntegrationDatabase();
describe('Installed compatible Egg definition reservations on PostgreSQL', () => {
  jest.setTimeout(30000);
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  const marker = randomUUID();
  const key = `tyravex.tests.${marker}`;
  const previousManifest = {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: key,
    name: 'Definition test',
    version: '1.0.0',
    category: 'discord_bot',
    runtime: { image: 'node:22-alpine', startup: 'npm start' },
    resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
    variables: [],
  };
  const nextManifest = {
    ...previousManifest,
    version: '1.1.0',
    description: 'New catalog metadata',
  };
  const pinnedImage = 'node:22-pinned-local-runtime';
  const snapshot = {
    formatVersion: 2,
    runtime: { image: pinnedImage, startup: 'node bot.js' },
    egg: { key, version: '1.0.0' },
    project: { kind: 'files' },
    marker,
  };
  let actorId: number,
    categoryId: string,
    repositoryId: string,
    serviceId: string,
    previousId: string,
    nextId: string,
    jobId: string;
  let ownRepository = false,
    ownCategory = false;
  let updates: EggServiceUpdateService;
  beforeAll(async () => {
    const [identity] = await db.$queryRaw<
      Array<{ database: string }>
    >`SELECT current_database() AS database`;
    if (identity.database !== 'tyravex_integration')
      throw new Error('Invalid test database');
    actorId = (
      await db.user.create({
        data: {
          username: `egg-definition-${marker}`,
          email: `${marker}@example.invalid`,
          password: 'test-only',
        },
      })
    ).id;
    const category = await db.serviceCategory.findUnique({
      where: { key: 'discord_bot' },
    });
    ownCategory = !category;
    categoryId = (
      category ??
      (await db.serviceCategory.create({
        data: { key: 'discord_bot', name: 'Discord Bots' },
      }))
    ).id;
    const repository = await db.eggRepository.findUnique({
      where: { url: TYRAVEX_EGGS_INDEX },
    });
    if (
      repository &&
      (!repository.isOfficial ||
        repository.status !== 'ENABLED' ||
        repository.archivedAt)
    )
      throw new Error('Unexpected shared official repository fixture');
    ownRepository = !repository;
    repositoryId = (
      repository ??
      (await db.eggRepository.create({
        data: {
          name: `Official fixture ${marker}`,
          url: TYRAVEX_EGGS_INDEX,
          isOfficial: true,
          status: 'ENABLED',
        },
      }))
    ).id;
    previousId = (
      await db.egg.create({
        data: {
          key,
          name: previousManifest.name,
          version: '1.0.0',
          manifest: previousManifest,
          repositoryId,
          isEnabled: true,
          sourceType: 'OFFICIAL',
        },
      })
    ).id;
    nextId = (
      await db.egg.create({
        data: {
          key,
          name: previousManifest.name,
          version: '1.1.0',
          manifest: nextManifest,
          repositoryId,
          isEnabled: true,
          sourceType: 'OFFICIAL',
        },
      })
    ).id;
    serviceId = (
      await db.service.create({
        data: {
          name: `Definition ${marker}`,
          categoryId,
          userId: actorId,
          eggId: previousId,
          installStatus: 'INSTALLED',
          dockerImage: pinnedImage,
        },
      })
    ).id;
    await db.serviceSoftwareConfiguration.create({
      data: {
        serviceId,
        family: 'nodejs',
        engine: 'nodejs',
        management: 'MANAGED',
        runtime: snapshot,
      },
    });
    jobId = (
      await db.job.create({
        data: {
          userId: actorId,
          serviceId,
          type: 'INSTALL',
          status: 'COMPLETED',
          installConfig: snapshot,
        },
      })
    ).id;
    updates = new EggServiceUpdateService(db as never);
  });
  beforeEach(async () => {
    await db.serviceWorkspaceOperation.deleteMany({ where: { serviceId } });
    await db.service.update({
      where: { id: serviceId },
      data: {
        eggId: previousId,
        installStatus: 'INSTALLED',
        dockerImage: pinnedImage,
      },
    });
    await db.egg.update({
      where: { id: nextId },
      data: { manifest: nextManifest },
    });
    await db.job.update({
      where: { id: jobId },
      data: { type: 'INSTALL', status: 'COMPLETED' },
    });
  });
  afterAll(async () => {
    try {
      await db.serviceWorkspaceOperation.deleteMany({ where: { serviceId } });
      await db.adminAuditLog.deleteMany({
        where: { targetType: 'SERVICE', targetId: serviceId },
      });
      await db.job.deleteMany({ where: { serviceId } });
      await db.service.delete({ where: { id: serviceId } });
      await db.egg.deleteMany({ where: { id: { in: [previousId, nextId] } } });
      if (ownRepository)
        await db.eggRepository.delete({ where: { id: repositoryId } });
      if (ownCategory)
        await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.user.delete({ where: { id: actorId } });
    } finally {
      await db.$disconnect();
    }
  });
  function workspace(operation: string, status: string, expired: boolean) {
    return db.serviceWorkspaceOperation.create({
      data: {
        id: randomUUID(),
        serviceId,
        actorId,
        nodeId: 'isolated-test-node',
        sessionId: 'isolated-test-session',
        operation,
        status,
        createdAt: new Date(Date.now() - 86400000),
        expiresAt: new Date(Date.now() + (expired ? -60000 : 60000)),
        requestEncrypted: 'test-only-uninterpreted-request',
        resultEncrypted: null,
        resultHash: null,
      },
    });
  }
  async function unchangedRuntime() {
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } }))
        .dockerImage,
    ).toBe(pinnedImage);
    expect(
      (
        await db.serviceSoftwareConfiguration.findUniqueOrThrow({
          where: { serviceId },
        })
      ).runtime,
    ).toEqual(snapshot);
    expect(
      (await db.job.findUniqueOrThrow({ where: { id: jobId } })).installConfig,
    ).toEqual(snapshot);
  }
  it('updates only the definition alongside an expired uncertain write and fresh runtime readers without altering history', async () => {
    const uncertain = await workspace('files.write', 'UNKNOWN', true);
    const reader = await workspace('runtime.logs', 'SENT', false);
    await expect(updates.apply(actorId, nextId)).resolves.toEqual({
      updated: 1,
      skipped: [],
    });
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } })).eggId,
    ).toBe(nextId);
    await unchangedRuntime();
    expect(
      await db.serviceWorkspaceOperation.findUniqueOrThrow({
        where: { id: uncertain.id },
      }),
    ).toEqual(uncertain);
    expect(
      await db.serviceWorkspaceOperation.findUniqueOrThrow({
        where: { id: reader.id },
      }),
    ).toEqual(reader);
  });
  it.each([
    ['files.write', 'UNKNOWN', true, true],
    ['files.mkdir', 'UNKNOWN', true, true],
    ['files.rename', 'UNKNOWN', true, true],
    ['files.remove', 'UNKNOWN', true, true],
    ['files.copy', 'UNKNOWN', true, true],
    ['files.archive', 'UNKNOWN', true, true],
    ['files.extract', 'UNKNOWN', true, true],
    ['runtime.logs', 'EXECUTING', false, true],
    ['runtime.console', 'UNKNOWN', true, true],
    ['minecraft.status.read', 'UNKNOWN', true, true],
    ['software.detect', 'SENT', false, true],
    ['files.write', 'UNKNOWN', false, false],
    ['files.write', 'PREPARED', false, false],
    ['files.write', 'SENT', false, false],
    ['files.write', 'EXECUTING', false, false],
    ['files.write', 'EXECUTING', true, false],
    ['software.apply', 'UNKNOWN', true, false],
    ['minecraft.config.save', 'UNKNOWN', true, false],
    ['minecraft.extensions.apply', 'UNKNOWN', true, false],
    ['minecraft.world.delete', 'UNKNOWN', true, false],
    ['backup.restore', 'UNKNOWN', true, false],
    ['backup.create', 'UNKNOWN', true, false],
    ['runtime.input', 'UNKNOWN', true, false],
    ['future.operation', 'UNKNOWN', true, false],
  ] as const)(
    'handles %s %s expired=%s without changing its historical state',
    async (operation, status, expired, allowed) => {
      const row = await workspace(operation, status, expired);
      const result = await updates.apply(actorId, nextId);
      expect(result.updated).toBe(allowed ? 1 : 0);
      if (!allowed)
        expect(result.skipped).toEqual([
          { serviceId, reason: 'SERVICE_OPERATION_ACTIVE' },
        ]);
      expect(
        await db.serviceWorkspaceOperation.findUniqueOrThrow({
          where: { id: row.id },
        }),
      ).toEqual(row);
      await unchangedRuntime();
    },
  );
  it.each([
    ['files.write', 'UNKNOWN', true],
    ['runtime.logs', 'SENT', false],
  ] as const)(
    'preserves conservative draft reservations for %s',
    async (operation, status, expired) => {
      await db.service.update({
        where: { id: serviceId },
        data: { installStatus: 'DRAFT' },
      });
      await workspace(operation, status, expired);
      expect(await updates.apply(actorId, nextId)).toEqual({
        updated: 0,
        skipped: [{ serviceId, reason: 'SERVICE_OPERATION_ACTIVE' }],
      });
      expect(
        (await db.service.findUniqueOrThrow({ where: { id: serviceId } }))
          .eggId,
      ).toBe(previousId);
    },
  );
  it('never applies an incompatible recipe even when only ignorable workspace rows exist', async () => {
    await workspace('files.write', 'UNKNOWN', true);
    await workspace('runtime.logs', 'SENT', false);
    await db.egg.update({
      where: { id: nextId },
      data: {
        manifest: {
          ...nextManifest,
          runtime: { ...nextManifest.runtime, image: 'node:24-alpine' },
        } as Prisma.InputJsonValue,
      },
    });
    expect(await updates.apply(actorId, nextId)).toEqual({
      updated: 0,
      skipped: [{ serviceId, reason: 'CONFIGURATION_REQUIRES_REVIEW' }],
    });
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } })).eggId,
    ).toBe(previousId);
    await unchangedRuntime();
  });
  it('still blocks active lifecycle jobs during a compatible definition update', async () => {
    await db.job.update({
      where: { id: jobId },
      data: { type: 'START', status: 'QUEUED' },
    });
    expect(await updates.apply(actorId, nextId)).toEqual({
      updated: 0,
      skipped: [{ serviceId, reason: 'SERVICE_OPERATION_ACTIVE' }],
    });
  });
});
