import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import {
  encryptServiceEnvironment,
  decryptServiceEnvironment,
} from '../configuration/service-environment.crypto';
import { DatabaseProvidersService } from './providers/database-providers.service';
import type { DatabaseHostConnection } from './providers/database-provider';
import type { DatabaseHostRecord } from './database-records';
import type { DatabaseHostDto } from './database.dto';
import type { AdminDatabaseHostDetails } from '@shared/types';

export function publicDatabaseHost(host: DatabaseHostRecord) {
  return {
    id: host.id,
    name: host.name,
    engine: host.engine,
    hostname: host.hostname,
    port: host.port,
    tls: host.tls,
    enabled: host.enabled,
    maxDatabases: host.maxDatabases,
    databaseCount: host.databaseCount ?? 0,
  };
}
@Injectable()
export class DatabaseHostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: DatabaseProvidersService,
  ) {}
  async ready() {
    const [row] = await this.prisma.$queryRaw<
      Array<{ ready: boolean }>
    >`SELECT to_regclass('public."ServiceDatabase"') IS NOT NULL AND to_regclass('public."ServiceDatabaseHost"') IS NOT NULL AND to_regclass('public."ServiceDatabasePolicy"') IS NOT NULL AND to_regclass('public."ServiceDatabaseUser"') IS NOT NULL AS ready`;
    return row?.ready === true;
  }
  async requireReady() {
    if (!(await this.ready()))
      throw new ServiceUnavailableException(
        'SERVICE_DATABASES_MIGRATION_REQUIRED',
      );
  }
  async list() {
    if (!(await this.ready()))
      return { state: 'migration-required', hosts: [] };
    const rows = await this.prisma.$queryRaw<
      DatabaseHostRecord[]
    >`SELECT h.*, (SELECT count(*)::int FROM "ServiceDatabase" d WHERE d."hostId"=h."id") AS "databaseCount" FROM "ServiceDatabaseHost" h ORDER BY h."name"`;
    return { state: 'ready', hosts: rows.map(publicDatabaseHost) };
  }
  async get(id: string) {
    const [row] = await this.prisma.$queryRaw<
      DatabaseHostRecord[]
    >`SELECT * FROM "ServiceDatabaseHost" WHERE "id"=${id}`;
    if (!row) throw new NotFoundException('DATABASE_HOST_NOT_FOUND');
    return row;
  }
  async details(id: string): Promise<AdminDatabaseHostDetails> {
    await this.requireReady();
    const host = await this.get(id);
    const credentials = this.connection(host);
    const [usage] = await this.prisma.$queryRaw<
      Array<{ count: number }>
    >`SELECT count(*)::int AS count FROM "ServiceDatabase" WHERE "hostId"=${id}`;
    // Keep administrative metadata on the guarded edit endpoint, separate from tenant host lists.
    return {
      ...publicDatabaseHost({ ...host, databaseCount: usage.count }),
      username: credentials.username,
      authDatabase: credentials.authDatabase,
      serverPublicKey: credentials.serverPublicKey,
      hasPassword: !!credentials.password,
    };
  }
  connection(host: DatabaseHostRecord): DatabaseHostConnection {
    const credentials = decryptServiceEnvironment(
      `database-host:${host.id}`,
      host.credentialsEncrypted,
    );
    return {
      engine: host.engine,
      hostname: host.hostname,
      port: host.port,
      tls: host.tls,
      username: credentials.username,
      password: credentials.password,
      authDatabase: credentials.authDatabase,
      serverPublicKey: credentials.serverPublicKey,
    };
  }
  async save(actorId: number, dto: DatabaseHostDto, hostId?: string) {
    await this.requireReady();
    const id = hostId || randomUUID();
    await this.prisma.$transaction(async (tx) => {
      // Read both identity and encrypted credentials after acquiring the provisioning lock.
      // An earlier snapshot could otherwise revert another administrator's endpoint or password.
      const previous = hostId
        ? (
            await tx.$queryRaw<
              DatabaseHostRecord[]
            >`SELECT * FROM "ServiceDatabaseHost" WHERE "id"=${id} FOR UPDATE`
          )[0]
        : undefined;
      if (hostId && !previous)
        throw new NotFoundException('DATABASE_HOST_NOT_FOUND');
      const credentials = previous
        ? decryptServiceEnvironment(
            `database-host:${id}`,
            previous.credentialsEncrypted,
          )
        : {};
      if (!dto.password && !credentials.password)
        throw new BadRequestException('DATABASE_HOST_PASSWORD_REQUIRED');
      const encrypted = encryptServiceEnvironment(`database-host:${id}`, {
        username: dto.username,
        password: dto.password || credentials.password,
        ...(dto.authDatabase ? { authDatabase: dto.authDatabase } : {}),
        ...(dto.serverPublicKey || credentials.serverPublicKey
          ? {
              serverPublicKey:
                dto.serverPublicKey || credentials.serverPublicKey,
            }
          : {}),
      });
      if (previous) {
        const [{ count }] = await tx.$queryRaw<
          Array<{ count: number }>
        >`SELECT count(*)::int AS count FROM "ServiceDatabase" WHERE "hostId"=${id}`;
        if (
          count &&
          (previous.engine !== dto.engine ||
            previous.hostname !== dto.hostname ||
            previous.port !== dto.port)
        )
          throw new ConflictException('DATABASE_HOST_IN_USE');
        if (count > dto.maxDatabases)
          throw new ConflictException('DATABASE_HOST_LIMIT_BELOW_USAGE');
      }
      await tx.$executeRaw`INSERT INTO "ServiceDatabaseHost" ("id","name","engine","hostname","port","tls","enabled","maxDatabases","credentialsEncrypted") VALUES (${id},${dto.name},${dto.engine},${dto.hostname},${dto.port},${dto.tls},${dto.enabled},${dto.maxDatabases},${encrypted}) ON CONFLICT ("id") DO UPDATE SET "name"=EXCLUDED."name", "engine"=EXCLUDED."engine", "hostname"=EXCLUDED."hostname", "port"=EXCLUDED."port", "tls"=EXCLUDED."tls", "enabled"=EXCLUDED."enabled", "maxDatabases"=EXCLUDED."maxDatabases", "credentialsEncrypted"=EXCLUDED."credentialsEncrypted", "updatedAt"=now()`;
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: previous ? 'DATABASE_HOST_UPDATED' : 'DATABASE_HOST_CREATED',
          targetType: 'DATABASE_HOST',
          targetId: id,
        },
      });
    });
    return publicDatabaseHost(await this.get(id));
  }
  async test(actorId: number, id: string) {
    await this.requireReady();
    const host = await this.get(id);
    try {
      await this.providers.for(host.engine).test(this.connection(host));
    } catch {
      throw new BadRequestException('DATABASE_HOST_CONNECTION_FAILED');
    }
    await this.prisma.adminAuditLog.create({
      data: {
        actorId,
        action: 'DATABASE_HOST_TESTED',
        targetType: 'DATABASE_HOST',
        targetId: id,
      },
    });
    return { ok: true };
  }
  async remove(actorId: number, id: string) {
    await this.requireReady();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "ServiceDatabaseHost" WHERE "id"=${id} FOR UPDATE`;
      const [{ count }] = await tx.$queryRaw<
        Array<{ count: number }>
      >`SELECT count(*)::int AS count FROM "ServiceDatabase" WHERE "hostId"=${id}`;
      if (count) throw new ConflictException('DATABASE_HOST_IN_USE');
      if (
        !(await tx.$executeRaw`DELETE FROM "ServiceDatabaseHost" WHERE "id"=${id}`)
      )
        throw new NotFoundException('DATABASE_HOST_NOT_FOUND');
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'DATABASE_HOST_REMOVED',
          targetType: 'DATABASE_HOST',
          targetId: id,
        },
      });
      return { removed: true };
    });
  }
}
