import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ServiceSftpCredential } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AccountCredentialStore } from '@/modules/account/credentials/account-credential.store';
import { NodesService } from '@/modules/nodes/nodes.service';
import { assertNodeNotUpdating } from '@/modules/nodes/updates/node-update-reservation';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceAccessService } from '../access/service-access.service';
import { assertDeferredServiceActor } from '../access/deferred-actor.policy';
import { assertTransferIdle } from '../transfers/transfer-reservation';
import {
  sftpEndpoint,
  sftpHash,
  sftpInput,
  sftpSecret,
  sftpSecretMatches,
} from './sftp-credential.policy';
type Row = Omit<
  ServiceSftpCredential,
  'createdAt' | 'expiresAt' | 'revokedAt' | 'lastUsedAt'
> & {
  serviceId: string;
  userId: number;
  secretHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
};
const project = (r: Row): ServiceSftpCredential => ({
  id: r.id,
  label: r.label,
  writable: r.writable,
  secrets: r.secrets,
  createdAt: r.createdAt.toISOString(),
  expiresAt: r.expiresAt.toISOString(),
  revokedAt: r.revokedAt?.toISOString() ?? null,
  lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
});
@Injectable()
export class ServiceSftpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ServiceAccessService,
    private readonly nodes: NodesService,
    private readonly agent: AgentWebSocketLifecycle,
    @Optional() private readonly accountKeys?: AccountCredentialStore,
  ) {}
  async available() {
    const r = await this.prisma.$queryRaw<
      { ready: boolean }[]
    >`SELECT to_regclass('public."ServiceSftpCredential"') IS NOT NULL AS ready`;
    return r[0]?.ready === true;
  }
  async read(actor: number, id: string, administrative = false) {
    await this.access.require(actor, id, 'service:sftp:connect', {
      administrative,
    });
    const service = await this.prisma.service.findUniqueOrThrow({
      where: { id },
      select: { nodeId: true, userId: true },
    });
    const ready = await this.available();
    const endpoint = sftpEndpoint(service.nodeId);
    const rows = ready
      ? await this.prisma.$queryRaw<
          Row[]
        >`SELECT * FROM "ServiceSftpCredential" WHERE "serviceId"=${id} AND (${administrative || service.userId === actor}=true OR "userId"=${actor}) ORDER BY "createdAt" DESC LIMIT 100`
      : [];
    if (administrative)
      await assertDeferredServiceActor(this.prisma, actor, [
        'service:manage:any',
      ]);
    const access = await this.access.require(
      actor,
      id,
      'service:sftp:connect',
      { administrative },
    );
    const network = access.permissions.includes('service:network:view');
    return {
      available: ready,
      enabled:
        !!endpoint &&
        !!service.nodeId &&
        this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.sftp.v1'),
      canWrite: access.permissions.includes('service:sftp:write'),
      canSecrets: access.permissions.includes('service:files:secrets'),
      host: network ? (endpoint?.host ?? null) : null,
      port: network ? (endpoint?.port ?? null) : null,
      hostKeyFingerprint: endpoint?.hostKeyFingerprint ?? null,
      credentials: rows
        .filter(
          (row) => administrative || access.isOwner || row.userId === actor,
        )
        .map(project),
    };
  }
  async issue(
    actor: number,
    id: string,
    input: unknown,
    administrative = false,
  ) {
    const value = sftpInput(input);
    const required = [
      'service:sftp:connect',
      'service:sftp:read',
      ...(value.writable ? ['service:sftp:write'] : []),
      ...(value.secrets ? ['service:files:secrets'] : []),
    ];
    await this.access.require(actor, id, required, { administrative });
    if (!(await this.available()))
      throw new ServiceUnavailableException('SERVICE_SFTP_MIGRATION_REQUIRED');
    const secret = sftpSecret(),
      credentialId = randomUUID(),
      hash = sftpHash(credentialId, secret);
    const expires = new Date(Date.now() + value.ttlMinutes * 60000);
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      await this.access.require(actor, id, required, { administrative }, tx);
      const service = await tx.service.findUniqueOrThrow({
        where: { id },
        select: { nodeId: true, installStatus: true },
      });
      if (
        !sftpEndpoint(service.nodeId) ||
        !service.nodeId ||
        !this.agent
          .getNodeCapabilities(service.nodeId)
          .includes('service.sftp.v1')
      )
        throw new ServiceUnavailableException('SERVICE_SFTP_DISABLED');
      if (service.installStatus !== 'INSTALLED')
        throw new ConflictException('SERVICE_NOT_INSTALLED');
      const count = await tx.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) FROM "ServiceSftpCredential" WHERE "serviceId"=${id} AND "revokedAt" IS NULL AND "expiresAt">CURRENT_TIMESTAMP`;
      if (Number(count[0]?.count) >= 5)
        throw new ConflictException('SERVICE_SFTP_CREDENTIAL_LIMIT');
      const rows = await tx.$queryRaw<
        Row[]
      >`INSERT INTO "ServiceSftpCredential" ("id","serviceId","userId","label","secretHash","writable","secrets","expiresAt") VALUES (${credentialId},${id},${actor},${value.label},${hash},${value.writable},${value.secrets},${expires}) RETURNING *`;
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'SERVICE_UPDATED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: {
            fields: ['sftp.credential'],
            writable: value.writable,
            secrets: value.secrets,
            expiresAt: expires.toISOString(),
          },
        },
      });
      return rows[0];
    });
    return {
      credential: project(row),
      username: credentialId,
      password: secret,
    };
  }
  async revoke(
    actor: number,
    id: string,
    credentialId: string,
    administrative = false,
  ) {
    await this.access.require(actor, id, 'service:sftp:connect', {
      administrative,
    });
    if (!(await this.available()))
      throw new ServiceUnavailableException('SERVICE_SFTP_MIGRATION_REQUIRED');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      await this.access.require(
        actor,
        id,
        'service:sftp:connect',
        { administrative },
        tx,
      );
      const service = await tx.service.findUniqueOrThrow({
        where: { id },
        select: { userId: true },
      });
      await tx.$executeRaw`UPDATE "ServiceSftpCredential" SET "revokedAt"=CURRENT_TIMESTAMP WHERE "id"=${credentialId} AND "serviceId"=${id} AND (${administrative || service.userId === actor}=true OR "userId"=${actor})`;
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'SERVICE_UPDATED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: { fields: ['sftp.revoke'], credentialId },
        },
      });
    });
    return { revoked: true };
  }
  async validate(nodeId: string, nodeToken: string, input: unknown) {
    if (!(await this.nodes.authenticateNode(nodeId, nodeToken)))
      throw new ForbiddenException();
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new BadRequestException('SERVICE_SFTP_INVALID');
    const v = input as {
      id: string;
      password?: string;
      publicKey?: string;
      leaseId: string;
    };
    const keyAuthentication = typeof v.publicKey === 'string';
    if (
      Object.keys(v).sort().join(',') !==
        (keyAuthentication ? 'id,leaseId,publicKey' : 'id,leaseId,password') ||
      !/^[a-f0-9-]{36}$/.test(v.id) ||
      !/^[a-f0-9-]{36}$/.test(v.leaseId) ||
      (keyAuthentication
        ? !v.publicKey || v.publicKey.length > 4096
        : typeof v.password !== 'string' || v.password.length !== 43)
    )
      throw new ForbiddenException();
    if (
      !sftpEndpoint(nodeId) ||
      !this.agent.getNodeCapabilities(nodeId).includes('service.sftp.v1') ||
      !(await this.available())
    )
      throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      // Serializing by service prevents parallel helpers from bypassing the disk budget.
      const initial = await tx.$queryRaw<
        Row[]
      >`SELECT * FROM "ServiceSftpCredential" WHERE "id"=${v.id}`;
      if (!initial[0]) throw new ForbiddenException();
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${initial[0].serviceId} FOR UPDATE`;
      // Keep the Service -> Node lock order shared by workspace and transfer mutations.
      await assertNodeNotUpdating(tx, nodeId);
      await assertTransferIdle(tx, initial[0].serviceId);
      const rows = await tx.$queryRaw<
        Row[]
      >`SELECT * FROM "ServiceSftpCredential" WHERE "id"=${v.id} FOR UPDATE`;
      const row = rows[0];
      if (
        !row ||
        row.revokedAt ||
        row.expiresAt.getTime() <= Date.now() ||
        !(keyAuthentication
          ? await this.accountKeys?.matchesSshKey(row.userId, v.publicKey!, tx)
          : sftpSecretMatches(v.id, v.password!, row.secretHash))
      )
        throw new ForbiddenException();
      const service = await tx.service.findFirst({
        where: { id: row.serviceId, nodeId, installStatus: 'INSTALLED' },
        select: { id: true, diskMb: true },
      });
      const user = await tx.user.findUnique({
        where: { id: row.userId },
        select: {
          isActive: true,
          roles: {
            where: {
              role: { permissions: { some: { name: 'service:manage:any' } } },
            },
            select: { roleId: true },
          },
        },
      });
      if (!service || !user?.isActive || !service.diskMb || service.diskMb < 1)
        throw new ForbiddenException();
      await this.access.require(
        row.userId,
        row.serviceId,
        [
          'service:sftp:connect',
          'service:sftp:read',
          ...(row.writable ? ['service:sftp:write'] : []),
          ...(row.secrets ? ['service:files:secrets'] : []),
        ],
        { administrative: user.roles.length > 0 },
        tx,
      );
      const active = await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "ServiceSftpCredential" WHERE "serviceId"=${row.serviceId} AND "leaseUntil">CURRENT_TIMESTAMP AND ("id"<>${v.id} OR "leaseId" IS DISTINCT FROM ${v.leaseId})`;
      if (active.length)
        throw new ConflictException('SERVICE_SFTP_SESSION_ACTIVE');
      await tx.$executeRaw`UPDATE "ServiceSftpCredential" SET "leaseId"=${v.leaseId},"leaseUntil"=CURRENT_TIMESTAMP+INTERVAL '25 seconds',"lastUsedAt"=CURRENT_TIMESTAMP WHERE "id"=${v.id}`;
      return {
        serviceId: row.serviceId,
        nodeId,
        readable: true,
        writable: row.writable,
        secrets: row.secrets,
        diskBytes: service.diskMb * 1024 * 1024,
        expiresAt: row.expiresAt.toISOString(),
        leaseSeconds: 20,
      };
    });
  }
}
