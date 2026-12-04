import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import repositoryEgg from '../../../eggs/test/fixtures/catalog-v1/discord-nodejs.json';
import { adaptRepositoryEgg } from '../../../eggs/catalog/egg-repository.adapter';
import { createServiceInstallSnapshotV2 } from '@/modules/jobs/service-install-snapshot';
import { SoftwarePlanService, softwareJson } from '../software-plan.service';
import { SoftwareViewService } from '../software-view.service';
import {
  bindSoftwarePlan,
  projectSoftwareResult,
} from '../operations/software-binding';
import { assertSoftwareIdle } from '../operations/software-reservation';
import { failUnclaimedSoftware } from '../operations/software-dispatch-recovery';
import type {
  ServiceInstallPayloadV2,
  PreviewSoftwareChange,
} from '@shared/types';
import { MINECRAFT_TOOL_READS } from '@shared/types';
import { assertMinecraftIdle } from '../../minecraft/tools/minecraft-reservation';

const url = requireIntegrationDatabase();
describe('immutable software plans on isolated PostgreSQL', () => {
  const marker = randomUUID();
  let db: PrismaService,
    actorId: number,
    serviceId: string,
    nodeId: string,
    categoryId: string,
    repositoryId: string,
    eggId: string;
  let snapshot: ServiceInstallPayloadV2;
  let createdCategory = false;
  const previous = {
    url: process.env.DATABASE_URL,
    key: process.env.SERVICE_ENVIRONMENT_KEY,
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.SERVICE_ENVIRONMENT_KEY = 'ab'.repeat(32);
    db = new PrismaService();
    await db.$connect();
    actorId = (
      await db.user.create({
        data: {
          username: marker,
          email: `${marker}@example.test`,
          password: 'test-hash',
        },
      })
    ).id;
    nodeId = (
      await db.node.create({ data: { name: marker, tokenHash: marker } })
    ).id;
    const category = await db.serviceCategory.findUnique({
      where: { key: 'discord_bot' },
    });
    createdCategory = !category;
    categoryId = (
      category ??
      (await db.serviceCategory.create({
        data: { key: 'discord_bot', name: marker },
      }))
    ).id;
    repositoryId = (
      await db.eggRepository.create({
        data: {
          name: marker,
          url: `https://example.test/${marker}`,
          status: 'ENABLED',
        },
      })
    ).id;
    const manifest = adaptRepositoryEgg(repositoryEgg);
    eggId = (
      await db.egg.create({
        data: {
          key: manifest.id,
          version: manifest.version,
          name: marker,
          repositoryId,
          manifest: softwareJson(manifest),
          isEnabled: true,
        },
      })
    ).id;
  });
  beforeEach(async () => {
    if (serviceId) {
      await db.serviceSoftwareOperation.deleteMany({ where: { serviceId } });
      await db.service.delete({ where: { id: serviceId } });
    }
    const service = await db.service.create({
      data: {
        name: marker,
        userId: actorId,
        nodeId,
        categoryId,
        eggId,
        installStatus: 'INSTALLED',
        memoryMb: 512,
        cpuPercent: 100,
        diskMb: 1024,
      },
    });
    serviceId = service.id;
    const configuration = await db.serviceEggConfiguration.create({
      data: {
        serviceId,
        sourceType: 'FILES',
        runtimeVersion: '22',
        environmentEncrypted: encryptServiceEnvironment(serviceId, {
          DISCORD_TOKEN: 'isolated-test-token',
        }),
        filesManifest: { revision: randomUUID(), files: [] },
      },
    });
    const manifest = adaptRepositoryEgg(repositoryEgg);
    snapshot = {
      ...createServiceInstallSnapshotV2(
        { ...service, eggConfiguration: configuration },
        { id: eggId, key: manifest.id, version: manifest.version },
        manifest,
      ),
      serviceId,
      jobId: randomUUID(),
    } as ServiceInstallPayloadV2;
    await db.serviceSoftwareConfiguration.create({
      data: {
        serviceId,
        family: 'nodejs',
        engine: 'nodejs',
        runtime: softwareJson({ payload: snapshot }),
      },
    });
  });
  afterAll(async () => {
    try {
      if (serviceId) {
        await db.serviceSoftwareOperation.deleteMany({ where: { serviceId } });
        await db.service.delete({ where: { id: serviceId } });
      }
      if (eggId) await db.egg.delete({ where: { id: eggId } });
      if (repositoryId)
        await db.eggRepository.delete({ where: { id: repositoryId } });
      if (categoryId && createdCategory)
        await db.serviceCategory.delete({ where: { id: categoryId } });
      if (nodeId) await db.node.delete({ where: { id: nodeId } });
      if (actorId) await db.user.delete({ where: { id: actorId } });
      await db.$disconnect();
    } finally {
      if (previous.url === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous.url;
      if (previous.key === undefined)
        delete process.env.SERVICE_ENVIRONMENT_KEY;
      else process.env.SERVICE_ENVIRONMENT_KEY = previous.key;
    }
  });
  const views = () =>
    new SoftwareViewService(
      db,
      {
        getNodeCapabilities: () => ['service.software.v1'],
        isNodeConnected: () => true,
      } as never,
      { readRuntime: () => Promise.resolve({ engine: 'nodejs' }) } as never,
    );
  async function preview(
    action: PreviewSoftwareChange['action'] = 'REINSTALL',
    owner = actorId,
  ) {
    const v = views();
    const service = await v.service(serviceId, actorId);
    const plans = new SoftwarePlanService(db, v, {} as never, {} as never);
    return plans.preview(
      owner,
      serviceId,
      {
        expectedUpdatedAt: service.updatedAt.toISOString(),
        action,
        target: { eggId, engine: 'nodejs', management: 'MANAGED' },
        startAfter: false,
      },
      owner,
    );
  }
  async function bind(id: string) {
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${serviceId} FOR UPDATE`;
      return bindSoftwarePlan(
        tx,
        actorId,
        await tx.service.findUniqueOrThrow({ where: { id: serviceId } }),
        id,
        randomUUID(),
      );
    });
  }
  it('rejects another owner and unapproved or expired plans without executing', async () => {
    await expect(preview('REINSTALL', actorId + 100000)).rejects.toThrow(
      'Service not found',
    );
    const plan = await preview();
    await expect(bind(plan.id)).rejects.toThrow('SOFTWARE_PLAN_EXPIRED');
    await db.serviceSoftwareOperation.update({
      where: { id: plan.id },
      data: { phase: 'APPROVED', expiresAt: new Date(0) },
    });
    await expect(bind(plan.id)).rejects.toThrow('SOFTWARE_PLAN_EXPIRED');
    expect(
      (
        await db.serviceSoftwareOperation.findUniqueOrThrow({
          where: { id: plan.id },
        })
      ).status,
    ).toBe('PREPARED');
  });
  it('invalidates a preview after configuration changes and after Egg is disabled', async () => {
    const plan = await preview();
    await db.serviceSoftwareOperation.update({
      where: { id: plan.id },
      data: { phase: 'APPROVED' },
    });
    await db.service.update({
      where: { id: serviceId },
      data: { name: `${marker}-changed` },
    });
    await expect(bind(plan.id)).rejects.toThrow('SOFTWARE_PLAN_EXPIRED');
    const next = await preview();
    await db.serviceSoftwareOperation.update({
      where: { id: next.id },
      data: { phase: 'APPROVED' },
    });
    await db.egg.update({ where: { id: eggId }, data: { isEnabled: false } });
    try {
      await expect(bind(next.id)).rejects.toThrow('SOFTWARE_EGG_INCOMPATIBLE');
    } finally {
      await db.egg.update({ where: { id: eggId }, data: { isEnabled: true } });
    }
  });
  it('serializes competing operations and reserves UNKNOWN outcomes until reconciliation', async () => {
    const a = await preview(),
      b = await preview();
    await db.serviceSoftwareOperation.updateMany({
      where: { id: { in: [a.id, b.id] } },
      data: { phase: 'APPROVED' },
    });
    const results = await Promise.allSettled([bind(a.id), bind(b.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const active = await db.serviceSoftwareOperation.findFirstOrThrow({
      where: { serviceId, status: 'EXECUTING' },
    });
    await db.serviceSoftwareOperation.update({
      where: { id: active.id },
      data: { status: 'UNKNOWN' },
    });
    await expect(
      db.$transaction((tx) => assertSoftwareIdle(tx, serviceId)),
    ).rejects.toThrow('SOFTWARE_OPERATION_ACTIVE');
    await db.$transaction((tx) =>
      projectSoftwareResult(tx, active.workspaceRequestId!, serviceId, {
        ok: true,
        data: { planId: active.id, backupId: randomUUID() },
      }),
    );
    await expect(
      db.$transaction((tx) => assertSoftwareIdle(tx, serviceId)),
    ).resolves.toBeUndefined();
    expect(
      (
        await db.serviceSoftwareConfiguration.findUniqueOrThrow({
          where: { serviceId },
        })
      ).engine,
    ).toBe('nodejs');
  });
  it.each([...MINECRAFT_TOOL_READS, 'runtime.console'])(
    'keeps an approved software plan valid after a completed %s read',
    async (operation) => {
      const plan = await preview();
      const approved = await db.serviceSoftwareOperation.update({
        where: { id: plan.id },
        data: { phase: 'APPROVED' },
      });
      await db.serviceWorkspaceOperation.create({
        data: {
          id: randomUUID(),
          serviceId,
          nodeId,
          actorId,
          sessionId: randomUUID(),
          operation,
          status: 'COMPLETED',
          requestEncrypted: 'isolated test',
          expiresAt: new Date(Date.now() + 60000),
          finishedAt: new Date(approved.createdAt.getTime() + 100),
        },
      });
      await expect(bind(plan.id)).resolves.toMatchObject({ planId: plan.id });
    },
  );
  it('invalidates an approved software plan after a real Minecraft configuration mutation', async () => {
    const plan = await preview();
    const approved = await db.serviceSoftwareOperation.update({
      where: { id: plan.id },
      data: { phase: 'APPROVED' },
    });
    await db.serviceWorkspaceOperation.create({
      data: {
        id: randomUUID(),
        serviceId,
        nodeId,
        actorId,
        sessionId: randomUUID(),
        operation: 'minecraft.config.save',
        status: 'COMPLETED',
        requestEncrypted: 'isolated test',
        expiresAt: new Date(Date.now() + 60000),
        finishedAt: new Date(approved.createdAt.getTime() + 100),
      },
    });
    await expect(bind(plan.id)).rejects.toThrow('SOFTWARE_REVISION_CHANGED');
  });
  it('ignores an unknown read outcome while retaining the unknown mutation recovery gate', async () => {
    const read = await db.serviceWorkspaceOperation.create({
      data: {
        id: randomUUID(),
        serviceId,
        nodeId,
        actorId,
        sessionId: randomUUID(),
        operation: 'minecraft.extensions.read',
        status: 'UNKNOWN',
        requestEncrypted: 'isolated test',
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await expect(
      db.$transaction((tx) => assertMinecraftIdle(tx, serviceId)),
    ).resolves.toBeUndefined();
    await db.serviceWorkspaceOperation.update({
      where: { id: read.id },
      data: { operation: 'minecraft.config.save' },
    });
    await expect(
      db.$transaction((tx) => assertMinecraftIdle(tx, serviceId)),
    ).rejects.toThrow('MC_RECOVERY_REQUIRED');
  });
  it('keeps configuration unchanged when the agent reports failure and retains its backup', async () => {
    const plan = await preview();
    await db.serviceSoftwareOperation.update({
      where: { id: plan.id },
      data: { phase: 'APPROVED' },
    });
    await bind(plan.id);
    const op = await db.serviceSoftwareOperation.findUniqueOrThrow({
        where: { id: plan.id },
      }),
      backupId = randomUUID();
    await db.$transaction((tx) =>
      projectSoftwareResult(tx, op.workspaceRequestId!, serviceId, {
        ok: false,
        error: 'SOFTWARE_DOWNLOAD_FAILED',
        data: { planId: plan.id, backupId },
      }),
    );
    expect(
      await db.serviceSoftwareOperation.findUnique({ where: { id: plan.id } }),
    ).toMatchObject({ status: 'FAILED', backupId });
    expect(
      (
        await db.serviceSoftwareConfiguration.findUniqueOrThrow({
          where: { serviceId },
        })
      ).runtime,
    ).toEqual({ payload: snapshot });
  });
  it('holds a failed partial mutation until a verified restore completes', async () => {
    const failed = await preview();
    await db.serviceSoftwareOperation.update({
      where: { id: failed.id },
      data: { phase: 'APPROVED' },
    });
    await bind(failed.id);
    const original = await db.serviceSoftwareOperation.findUniqueOrThrow({
      where: { id: failed.id },
    });
    await db.$transaction((tx) =>
      projectSoftwareResult(tx, original.workspaceRequestId!, serviceId, {
        ok: false,
        error: 'SOFTWARE_PUBLISH_FAILED',
        data: {
          planId: failed.id,
          backupId: randomUUID(),
          recoveryRequired: true,
        },
      }),
    );
    expect((await views().get(serviceId, actorId)).active?.id).toBe(failed.id);
    await expect(
      db.$transaction((tx) => assertSoftwareIdle(tx, serviceId)),
    ).rejects.toThrow('SOFTWARE_OPERATION_ACTIVE');
    const service = await views().service(serviceId);
    const restore = await new SoftwarePlanService(
      db,
      views(),
      {} as never,
      {} as never,
    ).preview(
      actorId,
      serviceId,
      {
        expectedUpdatedAt: service.updatedAt.toISOString(),
        action: 'RESTORE',
        target: { eggId, engine: 'nodejs', management: 'MANAGED' },
        restoreOperationId: failed.id,
        startAfter: false,
      },
      actorId,
    );
    await db.serviceSoftwareOperation.update({
      where: { id: restore.id },
      data: { phase: 'APPROVED' },
    });
    await bind(restore.id);
    const restoring = await db.serviceSoftwareOperation.findUniqueOrThrow({
      where: { id: restore.id },
    });
    await db.$transaction((tx) =>
      projectSoftwareResult(tx, restoring.workspaceRequestId!, serviceId, {
        ok: true,
        data: { planId: restore.id, backupId: randomUUID() },
      }),
    );
    expect(
      await db.serviceSoftwareOperation.findUnique({
        where: { id: failed.id },
      }),
    ).toMatchObject({ status: 'CANCELLED', phase: 'RECOVERED' });
    await expect(
      db.$transaction((tx) => assertSoftwareIdle(tx, serviceId)),
    ).resolves.toBeUndefined();
  });
  it('safely releases a plan that the agent never claimed', async () => {
    const plan = await preview();
    await db.serviceSoftwareOperation.update({
      where: { id: plan.id },
      data: { phase: 'APPROVED' },
    });
    await bind(plan.id);
    const operation = await db.serviceSoftwareOperation.findUniqueOrThrow({
      where: { id: plan.id },
    });
    await db.serviceWorkspaceOperation.create({
      data: {
        id: operation.workspaceRequestId!,
        serviceId,
        nodeId,
        actorId,
        sessionId: randomUUID(),
        operation: 'software.apply',
        status: 'SENT',
        requestEncrypted: 'isolated test',
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await failUnclaimedSoftware(db, operation.workspaceRequestId!);
    expect(
      await db.serviceSoftwareOperation.findUnique({ where: { id: plan.id } }),
    ).toMatchObject({ status: 'FAILED', errorCode: 'SOFTWARE_NOT_DISPATCHED' });
    await expect(
      db.$transaction((tx) => assertSoftwareIdle(tx, serviceId)),
    ).resolves.toBeUndefined();
    expect(
      (
        await db.serviceSoftwareConfiguration.findUniqueOrThrow({
          where: { serviceId },
        })
      ).runtime,
    ).toEqual({ payload: snapshot });
  });
  it('enforces schema state constraints and rejects auto-starting an empty reset', async () => {
    const plan = await preview();
    await expect(
      db.$executeRaw`UPDATE "ServiceSoftwareOperation" SET "progress"=101 WHERE "id"=${plan.id}`,
    ).rejects.toThrow();
    const service = await views().service(serviceId);
    await expect(
      new SoftwarePlanService(db, views(), {} as never, {} as never).preview(
        actorId,
        serviceId,
        {
          expectedUpdatedAt: service.updatedAt.toISOString(),
          action: 'RESET',
          target: { eggId, engine: 'nodejs', management: 'MANAGED' },
          startAfter: true,
        },
        actorId,
      ),
    ).rejects.toThrow('SOFTWARE_EMPTY_START_UNAVAILABLE');
    expect(
      await db.serviceSoftwareOperation.count({ where: { serviceId } }),
    ).toBe(1);
  });
});
