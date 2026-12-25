import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from '@/prisma/serial-prisma-pg';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ServiceWorkspaceBroker } from '../../workspace/service-workspace.broker';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import {
  assertDeferredServiceActor,
  administrativeWorkspacePermissions,
} from '../deferred-actor.policy';
import { assertServiceJobAccess } from '@/modules/jobs/service-job-access';

const url = requireIntegrationDatabase();
describe('Deferred service authority on real PostgreSQL', () => {
  jest.setTimeout(30000);
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  const prefix = `deferred-access-${randomUUID()}`;
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY;
  const globalNames = [
    'service:manage:any',
    'service:read:any',
    'service:minecraft:op:any',
    'service:software:manage:any',
    'service:software:reset:any',
    'service:install:any',
  ];
  const createdPermissions: string[] = [];
  let ownerId: number,
    adminId: number,
    serviceId: string,
    categoryId: string,
    nodeId: string,
    roleId: string;
  let permissions: Array<{ id: string; name: string }>;
  let broker: ServiceWorkspaceBroker;
  beforeAll(async () => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'de'.repeat(32);
    const [identity] = await db.$queryRaw<
      Array<{ database: string }>
    >`SELECT current_database() AS database`;
    if (identity.database !== 'tyravex_integration')
      throw new Error('Invalid test database');
    const users = await Promise.all(
      ['owner', 'admin'].map((name) =>
        db.user.create({
          data: {
            username: `${prefix}-${name}`,
            email: `${prefix}-${name}@example.invalid`,
            password: 'test-only',
          },
        }),
      ),
    );
    [ownerId, adminId] = users.map((user) => user.id);
    categoryId = (
      await db.serviceCategory.create({ data: { key: prefix, name: prefix } })
    ).id;
    nodeId = (
      await db.node.create({
        data: {
          name: prefix,
          tokenHash: createHash('sha256').update(prefix).digest('hex'),
        },
      })
    ).id;
    serviceId = (
      await db.service.create({
        data: {
          name: prefix,
          userId: ownerId,
          nodeId,
          categoryId,
          installStatus: 'INSTALLED',
        },
      })
    ).id;
    permissions = [];
    for (const name of globalNames) {
      let permission = await db.permission.findUnique({ where: { name } });
      if (!permission) {
        permission = await db.permission.create({ data: { name } });
        createdPermissions.push(permission.id);
      }
      permissions.push(permission);
    }
    roleId = (
      await db.role.create({
        data: {
          name: prefix,
          permissions: {
            connect: permissions.map((permission) => ({ id: permission.id })),
          },
        },
      })
    ).id;
    await db.userRole.create({ data: { userId: adminId, roleId } });
    broker = new ServiceWorkspaceBroker(
      db as never,
      { authenticateNode: () => Promise.resolve(true) } as never,
      { isCurrentNodeSession: () => true } as never,
    );
  });
  beforeEach(async () => {
    await db.user.updateMany({
      where: { id: { in: [ownerId, adminId] } },
      data: { isActive: true },
    });
    await db.role.update({
      where: { id: roleId },
      data: {
        permissions: {
          set: permissions.map((permission) => ({ id: permission.id })),
        },
      },
    });
    await db.userRole.upsert({
      where: { userId_roleId: { userId: adminId, roleId } },
      create: { userId: adminId, roleId },
      update: {},
    });
    await db.serviceWorkspaceOperation.deleteMany({ where: { serviceId } });
  });
  afterAll(async () => {
    try {
      broker?.onModuleDestroy();
      await db.serviceWorkspaceOperation.deleteMany({ where: { serviceId } });
      await db.service.delete({ where: { id: serviceId } });
      await db.node.delete({ where: { id: nodeId } });
      await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.userRole.deleteMany({
        where: { userId: { in: [ownerId, adminId] } },
      });
      await db.role.delete({ where: { id: roleId } });
      if (createdPermissions.length)
        await db.permission.deleteMany({
          where: { id: { in: createdPermissions } },
        });
      await db.user.deleteMany({ where: { id: { in: [ownerId, adminId] } } });
    } finally {
      await db.$disconnect();
      if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
      else process.env.SERVICE_ENVIRONMENT_KEY = oldKey;
    }
  });
  async function prepared(
    actorId: number,
    administrative: boolean,
    phase: 'deliver' | 'complete',
    operation = 'files.read',
    args: Record<string, unknown> = { path: '/bot.js' },
  ) {
    const administrativeRequired = administrative
      ? administrativeWorkspacePermissions(operation, args)
      : [];
    await assertDeferredServiceActor(db, actorId, administrativeRequired);
    return db.serviceWorkspaceOperation.create({
      data: {
        id: randomUUID(),
        serviceId,
        actorId,
        nodeId,
        sessionId: 'test-session',
        operation,
        administrative,
        status: phase === 'deliver' ? 'SENT' : 'EXECUTING',
        expiresAt: new Date(Date.now() + 60000),
        requestEncrypted: encryptServiceEnvironment(`workspace:${serviceId}`, {
          payload: JSON.stringify(args),
          access: JSON.stringify({
            ownerId,
            required: ['service:view'],
            ...(administrative ? { administrativeRequired } : {}),
          }),
        }),
      },
    });
  }
  async function deliver(id: string, phase: 'deliver' | 'complete') {
    if (phase === 'deliver')
      return broker.deliver(nodeId, 'test-token', 'test-session', id);
    return broker.complete(nodeId, 'test-token', 'test-session', id, {
      ok: true,
      data: { contentBase64: 'must-not-be-delivered' },
    });
  }
  it.each(['deliver', 'complete'] as const)(
    'rejects %s after the prepared owner account is disabled',
    async (phase) => {
      const op = await prepared(ownerId, false, phase);
      await db.user.update({
        where: { id: ownerId },
        data: { isActive: false },
      });
      await expect(deliver(op.id, phase)).rejects.toThrow(
        'SERVICE_ACTOR_ACCESS_REVOKED',
      );
      const unchanged = await db.serviceWorkspaceOperation.findUniqueOrThrow({
        where: { id: op.id },
      });
      expect(unchanged.status).toBe(op.status);
      expect(unchanged.resultEncrypted).toBeNull();
    },
  );
  it.each(['deliver', 'complete'] as const)(
    'rejects admin %s after removing the global grant, despite an active account',
    async (phase) => {
      const op = await prepared(adminId, true, phase);
      await db.role.update({
        where: { id: roleId },
        data: { permissions: { disconnect: { name: 'service:manage:any' } } },
      });
      await expect(deliver(op.id, phase)).rejects.toThrow(
        'SERVICE_ACTOR_ACCESS_REVOKED',
      );
      const unchanged = await db.serviceWorkspaceOperation.findUniqueOrThrow({
        where: { id: op.id },
      });
      expect(unchanged.status).toBe(op.status);
      expect(unchanged.resultEncrypted).toBeNull();
    },
  );
  it('does not replace a revoked specialized Minecraft grant with a general manage grant', async () => {
    const op = await prepared(
      adminId,
      true,
      'deliver',
      'minecraft.player.action',
      { tool: { action: 'op', name: 'TestPlayer' } },
    );
    await db.role.update({
      where: { id: roleId },
      data: {
        permissions: { disconnect: { name: 'service:minecraft:op:any' } },
      },
    });
    await expect(deliver(op.id, 'deliver')).rejects.toThrow(
      'SERVICE_ACTOR_ACCESS_REVOKED',
    );
  });
  it('rechecks the active actor and original administrative grant for lifecycle/install jobs', async () => {
    const job = {
      serviceId,
      installConfig: {
        _serviceAccess: {
          actorId: adminId,
          ownerId,
          required: 'service:power:start',
          administrative: true,
        },
      },
    };
    await db.$transaction((tx) => assertServiceJobAccess(tx, job));
    await db.userRole.delete({
      where: { userId_roleId: { userId: adminId, roleId } },
    });
    await expect(
      db.$transaction((tx) => assertServiceJobAccess(tx, job)),
    ).rejects.toThrow('SERVICE_ACTOR_ACCESS_REVOKED');
    const ownerJob = {
      serviceId,
      installConfig: {
        _serviceAccess: {
          actorId: ownerId,
          ownerId,
          required: 'service:power:start',
          administrative: false,
        },
      },
    };
    await db.$transaction((tx) => assertServiceJobAccess(tx, ownerJob));
    await db.user.update({ where: { id: ownerId }, data: { isActive: false } });
    await expect(
      db.$transaction((tx) => assertServiceJobAccess(tx, ownerJob)),
    ).rejects.toThrow('SERVICE_ACTOR_ACCESS_REVOKED');
  });
  it('requires the install grant for installation even when manage:any remains assigned', async () => {
    const job = {
      serviceId,
      installConfig: {
        _serviceAccess: {
          actorId: adminId,
          ownerId,
          required: 'service:software:manage',
          administrative: true,
        },
      },
    };
    await db.$transaction((tx) => assertServiceJobAccess(tx, job));
    await db.role.update({
      where: { id: roleId },
      data: { permissions: { disconnect: { name: 'service:install:any' } } },
    });
    await expect(
      db.$transaction((tx) => assertServiceJobAccess(tx, job)),
    ).rejects.toThrow('SERVICE_ACTOR_ACCESS_REVOKED');
  });
});
