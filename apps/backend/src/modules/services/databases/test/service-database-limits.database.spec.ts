import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from '@/prisma/serial-prisma-pg';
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
  it('returns edit metadata without secrets and preserves the stored password on edit', async () => {
    const details = await hosts.details(hostId);
    expect(details).toMatchObject({
      username: 'provider-test',
      hasPassword: true,
      databaseCount: 0,
    });
    expect(details).not.toHaveProperty('credentialsEncrypted');
    expect(details).not.toHaveProperty('password');
    expect(JSON.stringify(details)).not.toContain('private-host-password');
    await hosts.save(
      ownerId,
      {
        name: `${prefix}-renamed`,
        engine: details.engine,
        hostname: details.hostname,
        port: details.port,
        tls: details.tls,
        enabled: details.enabled,
        maxDatabases: details.maxDatabases,
        username: details.username,
      },
      hostId,
    );
    await hosts.test(ownerId, hostId);
    expect(provider.test).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'provider-test',
        password: 'private-host-password',
      }),
    );
    expect(JSON.stringify(await hosts.list())).not.toContain(
      'private-host-password',
    );
    expect(
      JSON.stringify(
        await db.adminAuditLog.findMany({ where: { targetId: hostId } }),
      ),
    ).not.toContain('private-host-password');
  });
  it('keeps in-use host identity and database count consistent with edit restrictions', async () => {
    await databases.create(ownerId, serviceId, { name: 'host-lock', hostId });
    const details = await hosts.details(hostId);
    expect(details.databaseCount).toBe(1);
    const input = {
      name: details.name,
      engine: details.engine,
      hostname: details.hostname,
      port: details.port,
      tls: details.tls,
      enabled: details.enabled,
      maxDatabases: details.maxDatabases,
      username: details.username,
    };
    await expect(
      hosts.save(ownerId, { ...input, port: 5555 }, hostId),
    ).rejects.toThrow('DATABASE_HOST_IN_USE');
    await expect(hosts.remove(ownerId, hostId)).rejects.toThrow(
      'DATABASE_HOST_IN_USE',
    );
    expect((await hosts.details(hostId)).port).toBe(details.port);
  });
  it('rechecks the host endpoint after waiting for a concurrent edit and allocation', async () => {
    const details = await hosts.details(hostId);
    let release!: () => void;
    let acquired!: () => void;
    let acquisitionFailed!: (error: unknown) => void;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    const locked = new Promise<void>((done, failed) => {
      acquired = done;
      acquisitionFailed = failed;
    });
    const writer = db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "ServiceDatabaseHost" WHERE "id"=${hostId} FOR UPDATE`;
        await tx.serviceDatabaseHost.update({
          where: { id: hostId },
          data: { port: 5556 },
        });
        await tx.serviceDatabase.create({
          data: {
            serviceId,
            hostId,
            ownerId,
            name: 'concurrent allocation',
            databaseName: `txd_${randomUUID().replaceAll('-', '').slice(0, 24)}`,
            engine: 'postgresql',
            status: 'ACTIVE',
          },
        });
        acquired();
        await gate;
      },
      { timeout: 10000 },
    );
    void writer.catch(acquisitionFailed);
    await locked;
    const saved = hosts
      .save(
        ownerId,
        {
          name: details.name,
          engine: details.engine,
          hostname: details.hostname,
          port: details.port,
          tls: details.tls,
          enabled: details.enabled,
          maxDatabases: details.maxDatabases,
          username: details.username,
        },
        hostId,
      )
      .then(
        () => null,
        (error: unknown) => error,
      );
    try {
      let blocked = false;
      for (let attempt = 0; attempt < 100; attempt++) {
        const [row] = await db.$queryRaw<
          Array<{ count: number }>
        >`SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND wait_event_type='Lock' AND query LIKE '%ServiceDatabaseHost%'`;
        if (row.count > 0) {
          blocked = true;
          break;
        }
        await new Promise((done) => setTimeout(done, 10));
      }
      expect(blocked).toBe(true);
      release();
      await writer;
      expect(await saved).toMatchObject({ message: 'DATABASE_HOST_IN_USE' });
      expect((await hosts.details(hostId)).port).toBe(5556);
    } finally {
      release();
      await writer;
      await saved;
      await db.serviceDatabase.deleteMany({ where: { hostId } });
      await db.serviceDatabaseHost.update({
        where: { id: hostId },
        data: { port: details.port },
      });
    }
  });
  it('does not recreate a removed host when a stale edit form is submitted', async () => {
    await expect(
      hosts.save(
        ownerId,
        {
          name: 'removed',
          engine: 'postgresql',
          hostname: '127.0.0.1',
          port: 5432,
          tls: false,
          enabled: false,
          maxDatabases: 1,
          username: 'test',
          password: 'test-only',
        },
        randomUUID(),
      ),
    ).rejects.toThrow('DATABASE_HOST_NOT_FOUND');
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
