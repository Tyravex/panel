import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';
import {
  decryptServiceEnvironment,
  encryptServiceEnvironment,
} from '../configuration/service-environment.crypto';
import { DatabaseHostsService } from './database-hosts.service';
import { DatabaseProvidersService } from './providers/database-providers.service';
import type { CreateDatabaseDto, DatabasePolicyDto } from './database.dto';
import type {
  DatabaseHostRecord,
  DatabaseRecord,
  DatabaseUserRecord,
} from './database-records';
import type { DatabaseGrant } from './providers/database-provider';

const emptyPolicy = () => ({
  databaseLimit: 0,
  userLimit: 0,
  allowedEngines: [] as string[],
});
@Injectable()
export class ServiceDatabasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hosts: DatabaseHostsService,
    private readonly providers: DatabaseProvidersService,
  ) {}
  private async lock(
    tx: Prisma.TransactionClient,
    actorId: number,
    serviceId: string,
    permission: string | readonly string[],
    administrative: boolean,
    internalOperationId?: string,
  ) {
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${serviceId} FOR UPDATE`;
    if (permission !== 'service:databases:credentials') {
      const [schema] = await tx.$queryRaw<
        Array<{ ready: boolean }>
      >`SELECT to_regclass('public."ServiceDatabaseOperation"') IS NOT NULL AS ready`;
      if (schema?.ready) {
        const [active] = await tx.$queryRaw<
          Array<{ count: number }>
        >`SELECT count(*)::int AS count FROM "ServiceDatabaseOperation" WHERE "serviceId"=${serviceId} AND "status" IN ('QUEUED','RUNNING','UNKNOWN') AND NOT ("id"=${internalOperationId ?? ''} AND "kind"='CLONE' AND "status"='RUNNING' AND "actorId"=${actorId} AND "administrative"=${administrative})`;
        if (active.count)
          throw new ConflictException('DATABASE_OPERATION_ACTIVE');
      }
    }
    return resolveServiceAccess(
      tx,
      actorId,
      serviceId,
      permission,
      administrative,
    );
  }
  private audit(
    tx: Pick<Prisma.TransactionClient, 'adminAuditLog'>,
    actorId: number,
    serviceId: string,
    action: string,
    databaseId?: string,
  ) {
    return tx.adminAuditLog.create({
      data: {
        actorId,
        action,
        targetType: 'SERVICE',
        targetId: serviceId,
        metadata: { databaseId: databaseId || null },
      },
    });
  }
  private async policy(
    db: Pick<Prisma.TransactionClient, '$queryRaw'>,
    serviceId: string,
  ) {
    const [policy] = await db.$queryRaw<
      DatabasePolicyDto[]
    >`SELECT "databaseLimit","userLimit","allowedEngines" FROM "ServiceDatabasePolicy" WHERE "serviceId"=${serviceId}`;
    return policy || emptyPolicy();
  }
  async overview(actorId: number, serviceId: string, administrative = false) {
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:databases:view',
      administrative,
    );
    if (!(await this.hosts.ready()))
      return {
        state: 'migration-required',
        policy: emptyPolicy(),
        databases: [],
        hosts: [],
        diskQuotaEnforced: false,
      };
    const [policy, rows, hosts] = await Promise.all([
      this.policy(this.prisma, serviceId),
      this.prisma.$queryRaw<
        Array<DatabaseRecord & { hostname: string; port: number }>
      >`SELECT d.*, h."hostname", h."port", h."tls" FROM "ServiceDatabase" d JOIN "ServiceDatabaseHost" h ON h."id"=d."hostId" WHERE d."serviceId"=${serviceId} ORDER BY d."createdAt"`,
      this.hosts.list(),
    ]);
    const users = await this.prisma.$queryRaw<
      DatabaseUserRecord[]
    >`SELECT u."id", u."databaseId", u."username", u."grant", u."status" FROM "ServiceDatabaseUser" u JOIN "ServiceDatabase" d ON d."id"=u."databaseId" WHERE d."serviceId"=${serviceId}`;
    const [backupSchema] = await this.prisma.$queryRaw<
      Array<{ ready: boolean }>
    >`SELECT to_regclass('public."ServiceDatabaseBackup"') IS NOT NULL AS ready`;
    const lastBackups = backupSchema?.ready
      ? await this.prisma.$queryRaw<
          Array<{ databaseId: string; createdAt: Date }>
        >`SELECT b."databaseId",max(b."createdAt") AS "createdAt" FROM "ServiceDatabaseBackup" b JOIN "ServiceDatabase" d ON d."id"=b."databaseId" WHERE d."serviceId"=${serviceId} AND b."origin"<>'upload' GROUP BY b."databaseId"`
      : [];
    return {
      state: 'ready',
      policy,
      databases: rows.map((row) => ({
        ...row,
        lastBackupAt:
          lastBackups
            .find((backup) => backup.databaseId === row.id)
            ?.createdAt.toISOString() ?? null,
        users: users
          .filter((user) => user.databaseId === row.id)
          .map((user) => ({ ...user, hasCredentials: true })),
      })),
      hosts: hosts.hosts
        .filter(
          (host) => host.enabled && policy.allowedEngines.includes(host.engine),
        )
        .map((publicHost) => publicHost),
      diskQuotaEnforced: false,
    };
  }
  async setPolicy(actorId: number, serviceId: string, dto: DatabasePolicyDto) {
    await this.hosts.requireReady();
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, actorId, serviceId, [], true);
      const [usage] = await tx.$queryRaw<
        Array<{ databases: number; users: number }>
      >`SELECT (SELECT count(*)::int FROM "ServiceDatabase" WHERE "serviceId"=${serviceId}) AS databases, (SELECT count(*)::int FROM "ServiceDatabaseUser" u JOIN "ServiceDatabase" d ON d."id"=u."databaseId" WHERE d."serviceId"=${serviceId}) AS users`;
      if (usage.databases > dto.databaseLimit || usage.users > dto.userLimit)
        throw new ConflictException('DATABASE_LIMIT_BELOW_USAGE');
      await tx.$executeRaw`INSERT INTO "ServiceDatabasePolicy" ("serviceId","databaseLimit","userLimit","allowedEngines") VALUES (${serviceId},${dto.databaseLimit},${dto.userLimit},${dto.allowedEngines}::text[]) ON CONFLICT ("serviceId") DO UPDATE SET "databaseLimit"=EXCLUDED."databaseLimit", "userLimit"=EXCLUDED."userLimit", "allowedEngines"=EXCLUDED."allowedEngines", "updatedAt"=now()`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_LIMITS_UPDATED',
      );
      return dto;
    });
  }
  async create(
    actorId: number,
    serviceId: string,
    dto: CreateDatabaseDto,
    administrative = false,
    internalOperationId?: string,
  ) {
    await this.hosts.requireReady();
    const id = randomUUID();
    const databaseName = `txd_${randomBytes(12).toString('hex')}`;
    const host = await this.prisma.$transaction(async (tx) => {
      const access = await this.lock(
        tx,
        actorId,
        serviceId,
        'service:databases:manage',
        administrative,
        internalOperationId,
      );
      if (access.ownerId === null)
        throw new BadRequestException('SERVICE_OWNER_REQUIRED');
      await tx.$queryRaw`SELECT "id" FROM "ServiceDatabaseHost" WHERE "id"=${dto.hostId} FOR UPDATE`;
      const [host] = await tx.$queryRaw<
        DatabaseHostRecord[]
      >`SELECT * FROM "ServiceDatabaseHost" WHERE "id"=${dto.hostId}`;
      if (!host?.enabled)
        throw new ConflictException('DATABASE_HOST_UNAVAILABLE');
      const policy = await this.policy(tx, serviceId);
      const [usage] = await tx.$queryRaw<
        Array<{ serviceCount: number; hostCount: number }>
      >`SELECT (SELECT count(*)::int FROM "ServiceDatabase" WHERE "serviceId"=${serviceId}) AS "serviceCount", (SELECT count(*)::int FROM "ServiceDatabase" WHERE "hostId"=${host.id}) AS "hostCount"`;
      if (
        !policy.allowedEngines.includes(host.engine) ||
        usage.serviceCount >= policy.databaseLimit ||
        usage.hostCount >= host.maxDatabases
      )
        throw new ConflictException('SERVICE_DATABASE_LIMIT_REACHED');
      await tx.$executeRaw`INSERT INTO "ServiceDatabase" ("id","serviceId","hostId","ownerId","name","databaseName","engine") VALUES (${id},${serviceId},${host.id},${access.ownerId},${dto.name},${databaseName},${host.engine})`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_PROVISION_REQUESTED',
        id,
      );
      return host;
    });
    try {
      await this.providers
        .for(host.engine)
        .createDatabase(this.hosts.connection(host), databaseName);
    } catch {
      await this.prisma
        .$executeRaw`UPDATE "ServiceDatabase" SET "status"='FAILED', "errorCode"='DATABASE_PROVISION_FAILED', "updatedAt"=now() WHERE "id"=${id}`;
      throw new ConflictException('DATABASE_PROVISION_FAILED');
    }
    await this.prisma
      .$executeRaw`UPDATE "ServiceDatabase" SET "status"='ACTIVE', "updatedAt"=now() WHERE "id"=${id}`;
    await this.audit(
      this.prisma,
      actorId,
      serviceId,
      'SERVICE_DATABASE_CREATED',
      id,
    );
    // Recheck access after the external provider finishes; never return data to a revoked member.
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:databases:manage',
      administrative,
    );
    return { id, databaseName, status: 'ACTIVE' };
  }
  private async record(
    tx: Pick<Prisma.TransactionClient, '$queryRaw'>,
    serviceId: string,
    id: string,
  ) {
    const [record] = await tx.$queryRaw<
      DatabaseRecord[]
    >`SELECT * FROM "ServiceDatabase" WHERE "id"=${id} AND "serviceId"=${serviceId}`;
    if (!record) throw new NotFoundException('SERVICE_DATABASE_NOT_FOUND');
    return record;
  }
  async remove(
    actorId: number,
    serviceId: string,
    id: string,
    administrative = false,
  ) {
    await this.hosts.requireReady();
    const { record, users } = await this.prisma.$transaction(async (tx) => {
      await this.lock(
        tx,
        actorId,
        serviceId,
        'service:databases:delete',
        administrative,
      );
      const record = await this.record(tx, serviceId, id);
      const users = await tx.$queryRaw<
        DatabaseUserRecord[]
      >`SELECT * FROM "ServiceDatabaseUser" WHERE "databaseId"=${id}`;
      const [schema] = await tx.$queryRaw<
        Array<{ ready: boolean }>
      >`SELECT to_regclass('public."ServiceDatabaseBackup"') IS NOT NULL AS ready`;
      if (schema?.ready) {
        const [backups] = await tx.$queryRaw<
          Array<{ count: number }>
        >`SELECT count(*)::int AS count FROM "ServiceDatabaseBackup" WHERE "databaseId"=${id}`;
        if (backups.count)
          throw new ConflictException('DATABASE_BACKUPS_PRESENT');
      }
      if (
        !['ACTIVE', 'FAILED'].includes(record.status) ||
        users.some((user) => ['PROVISIONING', 'DELETING'].includes(user.status))
      )
        throw new ConflictException('DATABASE_OPERATION_ACTIVE');
      await tx.$executeRaw`UPDATE "ServiceDatabase" SET "status"='DELETING', "updatedAt"=now() WHERE "id"=${id}`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_DELETE_REQUESTED',
        id,
      );
      return { record, users };
    });
    const host = await this.hosts.get(record.hostId);
    try {
      await this.providers.for(host.engine).dropDatabase(
        this.hosts.connection(host),
        record.databaseName,
        users.map((user) => user.username),
      );
    } catch {
      await this.prisma
        .$executeRaw`UPDATE "ServiceDatabase" SET "status"='FAILED', "errorCode"='DATABASE_DELETE_FAILED', "updatedAt"=now() WHERE "id"=${id}`;
      throw new ConflictException('DATABASE_DELETE_FAILED');
    }
    await this.prisma.$transaction(async (tx) => {
      const [schema] = await tx.$queryRaw<
        Array<{ ready: boolean }>
      >`SELECT to_regclass('public."ServiceDatabaseOperation"') IS NOT NULL AS ready`;
      // The service audit survives deletion; terminal per-database history cannot retain an orphan FK.
      if (schema?.ready)
        await tx.$executeRaw`DELETE FROM "ServiceDatabaseOperation" WHERE "databaseId"=${id} AND "status" IN ('COMPLETED','FAILED','SKIPPED')`;
      await tx.$executeRaw`DELETE FROM "ServiceDatabase" WHERE "id"=${id}`;
      await this.audit(tx, actorId, serviceId, 'SERVICE_DATABASE_REMOVED', id);
    });
    return { removed: true };
  }
  async createUser(
    actorId: number,
    serviceId: string,
    id: string,
    grant: DatabaseGrant,
    administrative = false,
    internalOperationId?: string,
  ) {
    await this.hosts.requireReady();
    const userId = randomUUID();
    const username = `txu_${randomBytes(12).toString('hex')}`;
    const password = randomBytes(32).toString('base64url');
    const record = await this.prisma.$transaction(async (tx) => {
      await this.lock(
        tx,
        actorId,
        serviceId,
        'service:databases:manage',
        administrative,
        internalOperationId,
      );
      const record = await this.record(tx, serviceId, id);
      if (record.status !== 'ACTIVE')
        throw new ConflictException('DATABASE_OPERATION_ACTIVE');
      const policy = await this.policy(tx, serviceId);
      const [{ count }] = await tx.$queryRaw<
        Array<{ count: number }>
      >`SELECT count(*)::int AS count FROM "ServiceDatabaseUser" u JOIN "ServiceDatabase" d ON d."id"=u."databaseId" WHERE d."serviceId"=${serviceId}`;
      if (count >= policy.userLimit)
        throw new ConflictException('SERVICE_DATABASE_USER_LIMIT_REACHED');
      const encrypted = encryptServiceEnvironment(
        `database-user:${serviceId}:${userId}`,
        { password },
      );
      await tx.$executeRaw`INSERT INTO "ServiceDatabaseUser" ("id","databaseId","username","grant","credentialsEncrypted") VALUES (${userId},${id},${username},${grant},${encrypted})`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_USER_REQUESTED',
        id,
      );
      return record;
    });
    const host = await this.hosts.get(record.hostId);
    try {
      await this.providers
        .for(host.engine)
        .createUser(
          this.hosts.connection(host),
          record.databaseName,
          username,
          password,
          grant,
        );
    } catch {
      await this.prisma
        .$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='FAILED', "updatedAt"=now() WHERE "id"=${userId}`;
      throw new ConflictException('DATABASE_USER_PROVISION_FAILED');
    }
    await this.prisma
      .$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='ACTIVE', "updatedAt"=now() WHERE "id"=${userId}`;
    await this.audit(
      this.prisma,
      actorId,
      serviceId,
      'SERVICE_DATABASE_USER_CREATED',
      id,
    );
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:databases:manage',
      administrative,
    );
    return {
      id: userId,
      username,
      grant,
      status: 'ACTIVE',
      hasCredentials: true,
    };
  }
  private async userOperation(
    actorId: number,
    serviceId: string,
    id: string,
    userId: string,
    administrative: boolean,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(
        tx,
        actorId,
        serviceId,
        'service:databases:manage',
        administrative,
      );
      const record = await this.record(tx, serviceId, id);
      if (record.status !== 'ACTIVE')
        throw new ConflictException('DATABASE_OPERATION_ACTIVE');
      const [user] = await tx.$queryRaw<
        DatabaseUserRecord[]
      >`SELECT * FROM "ServiceDatabaseUser" WHERE "id"=${userId} AND "databaseId"=${id}`;
      if (!user) throw new NotFoundException('DATABASE_USER_NOT_FOUND');
      if (!['ACTIVE', 'FAILED'].includes(user.status))
        throw new ConflictException('DATABASE_OPERATION_ACTIVE');
      await tx.$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='DELETING', "updatedAt"=now() WHERE "id"=${userId}`;
      return { record, user };
    });
  }
  async resetPassword(
    actorId: number,
    serviceId: string,
    id: string,
    userId: string,
    administrative = false,
  ) {
    await this.hosts.requireReady();
    const { record, user } = await this.userOperation(
      actorId,
      serviceId,
      id,
      userId,
      administrative,
    );
    const host = await this.hosts.get(record.hostId);
    const password = randomBytes(32).toString('base64url');
    try {
      await this.providers
        .for(host.engine)
        .resetPassword(
          this.hosts.connection(host),
          record.databaseName,
          user.username,
          password,
        );
    } catch {
      await this.prisma
        .$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='FAILED', "updatedAt"=now() WHERE "id"=${userId}`;
      throw new ConflictException('DATABASE_PASSWORD_RESET_FAILED');
    }
    const encrypted = encryptServiceEnvironment(
      `database-user:${serviceId}:${userId}`,
      { password },
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='ACTIVE', "credentialsEncrypted"=${encrypted}, "updatedAt"=now() WHERE "id"=${userId}`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_PASSWORD_RESET',
        id,
      );
    });
    return { ok: true };
  }
  async removeUser(
    actorId: number,
    serviceId: string,
    id: string,
    userId: string,
    administrative = false,
  ) {
    await this.hosts.requireReady();
    const { record, user } = await this.userOperation(
      actorId,
      serviceId,
      id,
      userId,
      administrative,
    );
    const host = await this.hosts.get(record.hostId);
    try {
      await this.providers
        .for(host.engine)
        .dropUser(
          this.hosts.connection(host),
          record.databaseName,
          user.username,
        );
    } catch {
      await this.prisma
        .$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='FAILED', "updatedAt"=now() WHERE "id"=${userId}`;
      throw new ConflictException('DATABASE_USER_DELETE_FAILED');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`DELETE FROM "ServiceDatabaseUser" WHERE "id"=${userId}`;
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_USER_REMOVED',
        id,
      );
    });
    return { removed: true };
  }
  async credentials(
    actorId: number,
    serviceId: string,
    id: string,
    userId: string,
    administrative = false,
  ) {
    await this.hosts.requireReady();
    return this.prisma.$transaction(async (tx) => {
      await this.lock(
        tx,
        actorId,
        serviceId,
        'service:databases:credentials',
        administrative,
      );
      const record = await this.record(tx, serviceId, id);
      const [user] = await tx.$queryRaw<
        DatabaseUserRecord[]
      >`SELECT * FROM "ServiceDatabaseUser" WHERE "id"=${userId} AND "databaseId"=${id} AND "status"='ACTIVE'`;
      if (!user) throw new NotFoundException('DATABASE_USER_NOT_FOUND');
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_CREDENTIALS_VIEWED',
        id,
      );
      return {
        username: user.username,
        password: decryptServiceEnvironment(
          `database-user:${serviceId}:${userId}`,
          user.credentialsEncrypted,
        ).password,
        database: record.databaseName,
        authDatabase:
          record.engine === 'mongodb' ? record.databaseName : undefined,
      };
    });
  }
  async recover(actorId: number, serviceId: string, id: string) {
    await this.hosts.requireReady();
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, actorId, serviceId, [], true);
      const record = await this.record(tx, serviceId, id);
      if (record.updatedAt.getTime() > Date.now() - 15 * 60000)
        throw new ConflictException('DATABASE_OPERATION_ACTIVE');
      const changed =
        await tx.$executeRaw`UPDATE "ServiceDatabase" SET "status"='FAILED', "errorCode"='DATABASE_OUTCOME_UNKNOWN', "updatedAt"=now() WHERE "id"=${id} AND "status" IN ('PROVISIONING','DELETING')`;
      const users =
        await tx.$executeRaw`UPDATE "ServiceDatabaseUser" SET "status"='FAILED', "updatedAt"=now() WHERE "databaseId"=${id} AND "status" IN ('PROVISIONING','DELETING') AND "updatedAt" < now() - interval '15 minutes'`;
      if (!changed && !users)
        throw new ConflictException('DATABASE_RECOVERY_NOT_REQUIRED');
      await this.audit(
        tx,
        actorId,
        serviceId,
        'SERVICE_DATABASE_OUTCOME_RECONCILED',
        id,
      );
      return { recovered: true, retrySafe: false };
    });
  }
}
