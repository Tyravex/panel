import { randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, readdir, rm, unlink } from 'node:fs/promises';
import type { DatabaseTenant } from '../browser/database-browser';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PrismaClient } from '@prisma/client';
import { SerialPrismaPg as PrismaPg } from '@/prisma/serial-prisma-pg';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { encryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import { DatabaseHostsService } from '../database-hosts.service';
import { DatabaseProvidersService } from '../providers/database-providers.service';
import { DatabaseWorkspaceService } from '../operations/database-workspace.service';
import { DatabaseOperationWorker } from '../operations/database-operation.worker';
import { DatabaseArchiveStore } from '../backups/database-archive.store';
import { DatabaseNativeTools } from '../backups/database-native-tools';
import { DatabaseBrowser } from '../browser/database-browser';
import { ServiceDatabasesService } from '../service-databases.service';

const url = requireIntegrationDatabase();
describe('Database workspace permissions, durable operations and quotas', () => {
  jest.setTimeout(30000);
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  const prisma = db as unknown as PrismaService;
  const provider = new DatabaseProvidersService();
  const hosts = new DatabaseHostsService(prisma, provider);
  const tools = {
    available: jest.fn().mockResolvedValue({ backup: true, restore: true }),
    run: jest.fn<
      Promise<number>,
      [
        DatabaseTenant,
        boolean,
        string,
        ((bytes: number) => void)?,
        number?,
        AbortSignal?,
      ]
    >(),
  };
  let owner: number,
    member: number,
    service: string,
    database: string,
    account: string,
    host: string,
    category: string,
    roleId: string,
    root: string,
    workspace: DatabaseWorkspaceService;
  const old = {
    key: process.env.SERVICE_ENVIRONMENT_KEY,
    root: process.env.SERVICE_DATABASE_BACKUP_DIRECTORY,
  };
  beforeAll(async () => {
    process.env.SERVICE_ENVIRONMENT_KEY = 'ad'.repeat(32);
    root = await mkdtemp(join(tmpdir(), 'tyravex-database-workspace-test-'));
    process.env.SERVICE_DATABASE_BACKUP_DIRECTORY = root;
    const prefix = randomUUID();
    owner = (
      await db.user.create({
        data: {
          username: prefix,
          email: `${prefix}@example.invalid`,
          password: 'test-only',
        },
      })
    ).id;
    const permission = await db.permission.upsert({
      where: { name: 'service:manage:any' },
      update: {},
      create: { id: randomUUID(), name: 'service:manage:any' },
    });
    roleId = (
      await db.role.create({
        data: {
          name: `${prefix}-admin`,
          permissions: { connect: { id: permission.id } },
        },
      })
    ).id;
    await db.userRole.create({ data: { userId: owner, roleId } });
    member = (
      await db.user.create({
        data: {
          username: prefix + '-member',
          email: `${prefix}-member@example.invalid`,
          password: 'test-only',
        },
      })
    ).id;
    category = (
      await db.serviceCategory.create({ data: { key: prefix, name: prefix } })
    ).id;
    service = (
      await db.service.create({
        data: { name: prefix, userId: owner, categoryId: category },
      })
    ).id;
    host = randomUUID();
    database = randomUUID();
    account = randomUUID();
    await db.$executeRaw`INSERT INTO "ServiceDatabaseHost" ("id","name","engine","hostname","port","tls","enabled","maxDatabases","credentialsEncrypted") VALUES (${host},'test','postgresql','127.0.0.1',15432,false,true,10,${encryptServiceEnvironment(`database-host:${host}`, { username: 'test-provider', password: 'not-used' })})`;
    await db.$executeRaw`INSERT INTO "ServiceDatabase" ("id","serviceId","hostId","ownerId","name","databaseName","engine","status") VALUES (${database},${service},${host},${owner},'Test','txd_abcdefabcdefabcdefabcdef','postgresql','ACTIVE')`;
    await db.$executeRaw`INSERT INTO "ServiceDatabaseUser" ("id","databaseId","username","grant","status","credentialsEncrypted") VALUES (${account},${database},'txu_abcdefabcdefabcdefabcdef','admin','ACTIVE',${encryptServiceEnvironment(`database-user:${service}:${account}`, { password: 'tenant-only-password' })})`;
    workspace = new DatabaseWorkspaceService(
      prisma,
      hosts,
      new DatabaseArchiveStore(),
      tools as unknown as DatabaseNativeTools,
    );
  });
  beforeEach(async () => {
    jest.restoreAllMocks();
    tools.run
      .mockReset()
      .mockImplementation(
        async (_target: DatabaseTenant, restore: boolean, file: string) => {
          if (!restore) await writeFile(file, 'PGDMP-test-record');
          return 17;
        },
      );
    await db.$executeRaw`DELETE FROM "ServiceDatabaseOperation" WHERE "serviceId"=${service}`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseBackup" WHERE "databaseId" IN (SELECT "id" FROM "ServiceDatabase" WHERE "serviceId"=${service})`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseBackupSchedule" WHERE "databaseId" IN (SELECT "id" FROM "ServiceDatabase" WHERE "serviceId"=${service})`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseUser" WHERE "databaseId" IN (SELECT "id" FROM "ServiceDatabase" WHERE "serviceId"=${service} AND "id"<>${database})`;
    await db.$executeRaw`DELETE FROM "ServiceDatabase" WHERE "serviceId"=${service} AND "id"<>${database}`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseBackupPolicy" WHERE "serviceId"=${service}`;
    await db.serviceMember.deleteMany({ where: { serviceId: service } });
    await db.serviceMember.create({
      data: {
        serviceId: service,
        userId: member,
        permissions: ['service:view', 'service:databases:view'],
      },
    });
    for (const file of await readdir(root)) await unlink(join(root, file));
  });
  afterAll(async () => {
    await db.$executeRaw`DELETE FROM "ServiceDatabaseOperation" WHERE "serviceId"=${service}`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseBackup" WHERE "databaseId" IN (SELECT "id" FROM "ServiceDatabase" WHERE "serviceId"=${service})`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseBackupSchedule" WHERE "databaseId" IN (SELECT "id" FROM "ServiceDatabase" WHERE "serviceId"=${service})`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseBackupPolicy" WHERE "serviceId"=${service}`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseUser" WHERE "databaseId" IN (SELECT "id" FROM "ServiceDatabase" WHERE "serviceId"=${service})`;
    await db.$executeRaw`DELETE FROM "ServiceDatabase" WHERE "serviceId"=${service}`;
    await db.$executeRaw`DELETE FROM "ServiceDatabasePolicy" WHERE "serviceId"=${service}`;
    await db.$executeRaw`DELETE FROM "ServiceDatabaseHost" WHERE "id"=${host}`;
    await db.adminAuditLog.deleteMany({
      where: { actorId: { in: [owner, member] } },
    });
    await db.serviceMember.deleteMany({ where: { serviceId: service } });
    await db.service.delete({ where: { id: service } });
    await db.serviceCategory.delete({ where: { id: category } });
    await db.userRole.deleteMany({ where: { userId: owner } });
    await db.role.delete({ where: { id: roleId } });
    await db.user.deleteMany({ where: { id: { in: [owner, member] } } });
    await db.$disconnect();
    await rm(root, { recursive: true, force: true });
    if (old.key === undefined) delete process.env.SERVICE_ENVIRONMENT_KEY;
    else process.env.SERVICE_ENVIRONMENT_KEY = old.key;
    if (old.root === undefined)
      delete process.env.SERVICE_DATABASE_BACKUP_DIRECTORY;
    else process.env.SERVICE_DATABASE_BACKUP_DIRECTORY = old.root;
  });
  it('service database view alone cannot read data, create backups or reveal backup archives', async () => {
    await expect(
      workspace.browse(member, service, database, false, { userId: account }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      workspace.enqueue(member, service, database, false, 'BACKUP', {
        userId: account,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      workspace.view(member, service, database, false),
    ).rejects.toMatchObject({ status: 403 });
    expect(tools.run).not.toHaveBeenCalled();
  });
  it('reserves one operation per service even for concurrent requests', async () => {
    const results = await Promise.allSettled([
      workspace.enqueue(owner, service, database, false, 'BACKUP', {
        userId: account,
      }),
      workspace.enqueue(owner, service, database, false, 'EXPORT', {
        userId: account,
      }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
  });
  it('persists and verifies backups without returning encrypted metadata or credentials', async () => {
    await workspace.enqueue(owner, service, database, false, 'BACKUP', {
      userId: account,
    });
    await new DatabaseOperationWorker(workspace).tick();
    const result = await workspace.view(owner, service, database, false);
    expect(result.operations[0]).toMatchObject({
      status: 'COMPLETED',
      phase: 'COMPLETED',
    });
    expect(result.backups).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain('tenant-only-password');
    expect(JSON.stringify(result)).not.toContain('metadataEncrypted');
    const download = await workspace.download(
      owner,
      service,
      database,
      result.backups[0].id,
      false,
    );
    await workspace.archives.removeTemporary(download.file);
  });
  it('rechecks access before running a queued operation', async () => {
    await db.serviceMember.update({
      where: { serviceId_userId: { serviceId: service, userId: member } },
      data: {
        permissions: [
          'service:view',
          'service:databases:view',
          'service:databases:backups:create',
        ],
      },
    });
    await workspace.enqueue(member, service, database, false, 'BACKUP', {
      userId: account,
    });
    await db.serviceMember.update({
      where: { serviceId_userId: { serviceId: service, userId: member } },
      data: { permissions: ['service:view'] },
    });
    await new DatabaseOperationWorker(workspace).tick();
    expect(tools.run).not.toHaveBeenCalled();
    const result = await workspace.view(owner, service, database, false);
    expect(result.operations[0].status).toBe('FAILED');
  });
  it('does not expose a late browser result after permissions are revoked', async () => {
    await db.serviceMember.update({
      where: { serviceId_userId: { serviceId: service, userId: member } },
      data: {
        permissions: [
          'service:view',
          'service:databases:view',
          'service:databases:data:view',
        ],
      },
    });
    jest
      .spyOn(DatabaseBrowser.prototype, 'objects')
      .mockImplementation(async () => {
        await db.serviceMember.update({
          where: { serviceId_userId: { serviceId: service, userId: member } },
          data: { permissions: ['service:view'] },
        });
        return [{ schema: 'private', name: 'secret', kind: 'TABLE' }];
      });
    await expect(
      workspace.browse(member, service, database, false, { userId: account }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('retains a verified safety copy and blocks retries after an uncertain restore', async () => {
    const upload = await workspace.upload(
      owner,
      service,
      database,
      false,
      Buffer.from('PGDMP-import'),
    );
    tools.run.mockImplementation(
      async (_target: DatabaseTenant, restore: boolean, file: string) => {
        if (restore) throw Error('DATABASE_RESTORE_FAILED');
        await writeFile(file, 'PGDMP-before');
        return 12;
      },
    );
    await workspace.enqueue(owner, service, database, false, 'IMPORT', {
      userId: account,
      backupId: upload.id,
      confirmation: 'txd_abcdefabcdefabcdefabcdef',
    });
    await new DatabaseOperationWorker(workspace).tick();
    const result = await workspace.view(owner, service, database, false);
    expect(result.operations[0].status).toBe('UNKNOWN');
    expect(result.backups.some((row) => row.origin === 'safety')).toBe(true);
    await expect(
      workspace.enqueue(owner, service, database, false, 'BACKUP', {
        userId: account,
      }),
    ).rejects.toThrow('DATABASE_OPERATION_ACTIVE');
  });
  it('enforces manual limits independently from automatic retention', async () => {
    await workspace.policy(owner, service, database, {
      manualLimit: 1,
      automaticLimit: 2,
      maxBytes: 1048576,
    });
    await workspace.upload(
      owner,
      service,
      database,
      false,
      Buffer.from('PGDMP-one'),
    );
    await expect(
      workspace.upload(
        owner,
        service,
        database,
        false,
        Buffer.from('PGDMP-two'),
      ),
    ).rejects.toThrow('DATABASE_BACKUP_LIMIT');
    await workspace.enqueue(
      owner,
      service,
      database,
      false,
      'BACKUP',
      { userId: account, keep: 2 },
      true,
    );
    await new DatabaseOperationWorker(workspace).tick();
    const result = await workspace.view(owner, service, database, false);
    expect(result.backups.map((row) => row.origin).sort()).toEqual([
      'scheduled',
      'upload',
    ]);
  });
  it('does not accept an unrelated backup or a forged confirmation', async () => {
    await expect(
      workspace.enqueue(owner, service, database, false, 'RESTORE', {
        userId: account,
        backupId: randomUUID(),
        confirmation: 'wrong',
      }),
    ).rejects.toThrow('DATABASE_CONFIRMATION_REQUIRED');
    await expect(
      workspace.download(owner, service, randomUUID(), randomUUID(), false),
    ).rejects.toThrow('SERVICE_DATABASE_NOT_FOUND');
  });
  it('keeps unresolved database operations reserved against service changes', async () => {
    const { assertSoftwareIdle } =
      await import('../../software/operations/software-reservation');
    await workspace.enqueue(owner, service, database, false, 'BACKUP', {
      userId: account,
    });
    await expect(
      db.$transaction((tx) => assertSoftwareIdle(tx, service)),
    ).rejects.toThrow('DATABASE_OPERATION_ACTIVE');
    await expect(
      db.$transaction((tx) =>
        assertSoftwareIdle(tx, service, { allowDatabaseStop: true }),
      ),
    ).resolves.toBeUndefined();
  });
  it('restores into a separately provisioned database without changing the source', async () => {
    const registry = {
      for: () => ({
        createDatabase: jest.fn().mockResolvedValue(undefined),
        createUser: jest.fn().mockResolvedValue(undefined),
      }),
    } as unknown as DatabaseProvidersService;
    const databases = new ServiceDatabasesService(prisma, hosts, registry);
    await databases.setPolicy(owner, service, {
      databaseLimit: 5,
      userLimit: 5,
      allowedEngines: ['postgresql'],
    });
    const upload = await workspace.upload(
      owner,
      service,
      database,
      false,
      Buffer.from('PGDMP-clone'),
    );
    await workspace.enqueue(owner, service, database, false, 'CLONE', {
      userId: account,
      backupId: upload.id,
      name: 'Restored separately',
    });
    jest.spyOn(DatabaseBrowser.prototype, 'objects').mockResolvedValue([]);
    await new DatabaseOperationWorker(workspace, databases).tick();
    const result = await workspace.view(owner, service, database, false);
    expect(result.operations[0].status).toBe('COMPLETED');
    expect(result.operations[0].destinationId).toBeTruthy();
    expect(result.operations[0].destinationId).not.toBe(database);
    const [destination] = await db.$queryRaw<
      Array<{ serviceId: string; status: string; name: string }>
    >`SELECT "serviceId","status","name" FROM "ServiceDatabase" WHERE "id"=${result.operations[0].destinationId!}`;
    expect(destination).toMatchObject({
      serviceId: service,
      status: 'ACTIVE',
      name: 'Restored separately',
    });
    expect(
      (tools.run.mock.calls.at(-1)?.[0] as DatabaseTenant).database,
    ).not.toBe('txd_abcdefabcdefabcdefabcdef');
  });
  it('protects stored archives before deletion and removes terminal history after explicit cleanup', async () => {
    const dropDatabase = jest.fn().mockResolvedValue(undefined);
    const registry = {
      for: () => ({ dropDatabase }),
    } as unknown as DatabaseProvidersService;
    const databases = new ServiceDatabasesService(prisma, hosts, registry);
    await workspace.enqueue(owner, service, database, false, 'BACKUP', {
      userId: account,
    });
    await new DatabaseOperationWorker(workspace).tick();
    await expect(databases.remove(owner, service, database)).rejects.toThrow(
      'DATABASE_BACKUPS_PRESENT',
    );
    expect(dropDatabase).not.toHaveBeenCalled();
    const view = await workspace.view(owner, service, database, false);
    for (const backup of view.backups)
      await workspace.removeBackup(owner, service, database, backup.id, false);
    await expect(databases.remove(owner, service, database)).resolves.toEqual({
      removed: true,
    });
    expect(dropDatabase).toHaveBeenCalledTimes(1);
    expect(
      await db.$queryRaw`SELECT "id" FROM "ServiceDatabaseOperation" WHERE "databaseId"=${database}`,
    ).toEqual([]);
  });
});
