import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { DatabaseHostsService } from '../database-hosts.service';
import { ServiceDatabasesService } from '../service-databases.service';
import { DatabaseProvidersService } from '../providers/database-providers.service';
import { ServiceMembersService } from '../../members/service-members.service';
import { resolveServiceAccess } from '../../access/service-access.service';
import { ServiceSchedulesService } from '@/modules/service-schedules/service-schedules.service';
import { ServiceSchedulesWorker } from '@/modules/service-schedules/service-schedules.worker';
import {
  scheduleActor,
  scheduleRunActor,
} from '@/modules/service-schedules/schedule-access';

const url = requireIntegrationDatabase();
describe('Service database quotas and membership on real PostgreSQL', () => {
  jest.setTimeout(30000);
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  const oldKey = process.env.SERVICE_ENVIRONMENT_KEY;
  const prefix = `access-db-${randomUUID()}`;
  const provider = {
    test: jest.fn(),
    createDatabase: jest.fn(),
    dropDatabase: jest.fn(),
    createUser: jest.fn(),
    dropUser: jest.fn(),
    resetPassword: jest.fn(),
  };
  const registry = {
    for: () => provider,
  } as unknown as DatabaseProvidersService;
  const prisma = db as unknown as PrismaService;
  const hosts = new DatabaseHostsService(prisma, registry),
    databases = new ServiceDatabasesService(prisma, hosts, registry),
    members = new ServiceMembersService(prisma);
  let ownerId: number,
    delegateId: number,
    targetId: number,
    serviceId: string,
    categoryId: string,
    hostId: string;
  beforeAll(async () => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'cd'.repeat(32);
    const [identity] = await db.$queryRaw<
      Array<{ database: string }>
    >`SELECT current_database() AS database`;
    if (identity.database !== 'tyravex_integration')
      throw new Error('Invalid test database');
    const users = await Promise.all(
      ['owner', 'delegate', 'target'].map((name) =>
        db.user.create({
          data: {
            username: `${prefix}-${name}`,
            email: `${prefix}-${name}@example.invalid`,
            password: 'test-only',
          },
        }),
      ),
    );
    [ownerId, delegateId, targetId] = users.map((user) => user.id);
    const category = await db.serviceCategory.create({
      data: { key: prefix, name: prefix },
    });
    categoryId = category.id;
    const service = await db.service.create({
      data: { name: prefix, userId: ownerId, categoryId },
    });
    serviceId = service.id;
    hostId = (
      await hosts.save(ownerId, {
        name: prefix,
        engine: 'postgresql',
        hostname: '127.0.0.1',
        port: 5432,
        tls: false,
        enabled: true,
        maxDatabases: 10,
        username: 'provider-test',
        password: 'private-host-password',
      })
    ).id;
  });
  beforeEach(async () => {
    jest.resetAllMocks();
    provider.createDatabase.mockResolvedValue(undefined);
    provider.createUser.mockResolvedValue(undefined);
    await db.$executeRaw`DELETE FROM "ServiceDatabase" WHERE "serviceId"=${serviceId}`;
    await db.serviceMember.deleteMany({ where: { serviceId } });
    await db.$executeRaw`DELETE FROM "ServiceInvitation" WHERE "serviceId"=${serviceId}`;
    await databases.setPolicy(ownerId, serviceId, {
      databaseLimit: 1,
      userLimit: 1,
      allowedEngines: ['postgresql'],
    });
  });
  afterAll(async () => {
    try {
      await db.$executeRaw`DELETE FROM "ServiceDatabase" WHERE "serviceId"=${serviceId}`;
      await db.$executeRaw`DELETE FROM "ServiceDatabaseHost" WHERE "id"=${hostId}`;
      await db.adminAuditLog.deleteMany({
        where: { actorId: { in: [ownerId, delegateId, targetId] } },
      });
      await db.service.delete({ where: { id: serviceId } });
      await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.user.deleteMany({
        where: { id: { in: [ownerId, delegateId, targetId] } },
      });
    } finally {
      await db.$disconnect();
      if (oldKey === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
      else process.env.SERVICE_ENVIRONMENT_KEY = oldKey;
    }
  });
  it('reserves quotas under the service lock for concurrent creates', async () => {
    const result = await Promise.allSettled([
      databases.create(ownerId, serviceId, { name: 'one', hostId }),
      databases.create(ownerId, serviceId, { name: 'two', hostId }),
    ]);
    expect(result.filter((item) => item.status === 'fulfilled')).toHaveLength(
      1,
    );
    expect(result.filter((item) => item.status === 'rejected')).toHaveLength(1);
    expect(provider.createDatabase).toHaveBeenCalledTimes(1);
    const overview = await databases.overview(ownerId, serviceId);
    expect(overview.databases).toHaveLength(1);
  });
  it('enforces account quotas concurrently and keeps passwords out of list/audit responses', async () => {
    const database = await databases.create(ownerId, serviceId, {
      name: 'accounts',
      hostId,
    });
    const result = await Promise.allSettled([
      databases.createUser(ownerId, serviceId, database.id, 'read'),
      databases.createUser(ownerId, serviceId, database.id, 'admin'),
    ]);
    expect(result.filter((item) => item.status === 'fulfilled')).toHaveLength(
      1,
    );
    expect(provider.createUser).toHaveBeenCalledTimes(1);
    const password = (
      provider.createUser.mock.calls as unknown[][]
    )[0][3] as string;
    const overview = await databases.overview(ownerId, serviceId);
    expect(JSON.stringify(overview)).not.toContain(password);
    expect(JSON.stringify(overview)).not.toContain('private-host-password');
    const audit = await db.adminAuditLog.findMany({
      where: { targetId: serviceId },
    });
    expect(JSON.stringify(audit)).not.toContain(password);
    const user = overview.databases[0].users[0];
    const credentials = await databases.credentials(
      ownerId,
      serviceId,
      database.id,
      user.id,
    );
    expect(credentials.password).toBe(password);
  });
  it('blocks database mutations and credential reads without their separate grants', async () => {
    await members.add(ownerId, serviceId, delegateId, [
      'service:view',
      'service:databases:view',
    ]);
    await expect(
      databases.overview(delegateId, serviceId),
    ).resolves.toMatchObject({ state: 'ready' });
    await expect(
      databases.create(delegateId, serviceId, { name: 'forbidden', hostId }),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
    const database = await databases.create(ownerId, serviceId, {
      name: 'owned',
      hostId,
    });
    const user = await databases.createUser(
      ownerId,
      serviceId,
      database.id,
      'read',
    );
    await expect(
      databases.credentials(delegateId, serviceId, database.id, user.id),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
  it('rechecks access after external provisioning finishes', async () => {
    await members.add(ownerId, serviceId, delegateId, [
      'service:view',
      'service:databases:view',
      'service:databases:manage',
    ]);
    let release!: () => void, entered!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    provider.createDatabase.mockImplementationOnce(() => {
      entered();
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    const pending = databases.create(delegateId, serviceId, {
      name: 'revoked',
      hostId,
    });
    const asserted = expect(pending).rejects.toThrow('not found');
    await started;
    await members.remove(ownerId, serviceId, delegateId);
    release();
    await asserted;
  });
  it('does not accept an invitation after its delegator loses the required grant', async () => {
    await members.add(ownerId, serviceId, delegateId, [
      'service:view',
      'service:members:manage',
      'service:members:view',
      'service:console:view',
    ]);
    const target = await db.user.findUniqueOrThrow({ where: { id: targetId } });
    const invitation = await members.invite(
      delegateId,
      serviceId,
      target.username,
      ['service:view', 'service:console:view'],
    );
    await members.update(ownerId, serviceId, delegateId, ['service:view']);
    await expect(members.accept(targetId, invitation.id)).rejects.toThrow(
      'SERVICE_PERMISSION_REQUIRED',
    );
    await expect(
      resolveServiceAccess(prisma, targetId, serviceId),
    ).rejects.toThrow('not found');
  });
  it('lets the invited account accept exactly once and rejects delegation escalation', async () => {
    await members.add(ownerId, serviceId, delegateId, [
      'service:view',
      'service:members:manage',
      'service:members:view',
      'service:console:view',
    ]);
    const target = await db.user.findUniqueOrThrow({ where: { id: targetId } });
    await expect(
      members.invite(delegateId, serviceId, target.username, [
        'service:view',
        'service:files:secrets',
      ]),
    ).rejects.toThrow('DELEGATION_DENIED');
    const invitation = await members.invite(
      delegateId,
      serviceId,
      target.username,
      ['service:view', 'service:console:view'],
    );
    await expect(
      members.accept(targetId, invitation.id),
    ).resolves.toMatchObject({ accepted: true });
    await expect(members.accept(targetId, invitation.id)).rejects.toThrow(
      'EXPIRED',
    );
    await expect(
      resolveServiceAccess(prisma, targetId, serviceId, 'service:console:send'),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
  it('persists schedule authors and records revoked access instead of running as the owner', async () => {
    await db.service.update({
      where: { id: serviceId },
      data: { installStatus: 'INSTALLED' },
    });
    await members.add(ownerId, serviceId, delegateId, [
      'service:view',
      'service:schedules:view',
      'service:schedules:manage',
      'service:power:stop',
    ]);
    const schedules = new ServiceSchedulesService(prisma);
    const schedule = await schedules.save(delegateId, serviceId, {
      name: 'Delegated stop',
      action: 'STOP',
      cadence: 'ONCE',
      timezone: 'UTC',
      at: new Date(Date.now() + 3600000).toISOString(),
      time: null,
      days: [],
      stopForBackup: false,
      resumeAfterBackup: false,
      enabled: true,
    });
    await expect(scheduleActor(prisma, schedule)).resolves.toBe(delegateId);
    await members.remove(ownerId, serviceId, delegateId);
    await expect(scheduleActor(prisma, schedule)).rejects.toThrow(
      'SCHEDULE_ACCESS_REVOKED',
    );
    await db.serviceSchedule.update({
      where: { id: schedule.id },
      data: { nextRunAt: new Date(Date.now() - 1000) },
    });
    const worker = new ServiceSchedulesWorker(
      prisma,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await (
      worker as unknown as {
        claim: (id: string, serviceId: string) => Promise<void>;
      }
    ).claim(schedule.id, serviceId);
    const run = await db.serviceScheduleRun.findFirstOrThrow({
      where: { scheduleId: schedule.id },
    });
    expect(run.status).toBe('SKIPPED');
    expect(run.errorCode).toBe('SCHEDULE_ACCESS_REVOKED');
    await expect(scheduleRunActor(prisma, run)).rejects.toThrow(
      'SCHEDULE_ACCESS_REVOKED',
    );
  });
  it('suspends retained members and refuses provisioning before assigning an owner', async () => {
    await members.add(ownerId, serviceId, delegateId, [
      'service:view',
      'service:databases:view',
      'service:databases:manage',
    ]);
    await db.service.update({
      where: { id: serviceId },
      data: { userId: null },
    });
    try {
      await expect(
        databases.create(
          ownerId,
          serviceId,
          { name: 'unassigned', hostId },
          true,
        ),
      ).rejects.toThrow('SERVICE_OWNER_REQUIRED');
      await expect(
        resolveServiceAccess(prisma, delegateId, serviceId),
      ).rejects.toThrow('not found');
      expect(provider.createDatabase).not.toHaveBeenCalled();
    } finally {
      await db.service.update({
        where: { id: serviceId },
        data: { userId: ownerId },
      });
    }
  });
  it('does not accept an invitation from an owner whose account was disabled after inviting', async () => {
    const target = await db.user.findUniqueOrThrow({ where: { id: targetId } });
    const invitation = await members.invite(
      ownerId,
      serviceId,
      target.username,
      ['service:view'],
    );
    await db.user.update({ where: { id: ownerId }, data: { isActive: false } });
    try {
      await expect(members.accept(targetId, invitation.id)).rejects.toThrow(
        'SERVICE_INVITATION_EXPIRED',
      );
      expect(
        await db.serviceMember.findUnique({
          where: { serviceId_userId: { serviceId, userId: targetId } },
        }),
      ).toBeNull();
    } finally {
      await db.user.update({
        where: { id: ownerId },
        data: { isActive: true },
      });
    }
  });
});
