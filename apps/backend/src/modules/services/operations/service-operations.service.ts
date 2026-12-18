import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  ServiceOperationsView,
  ServiceRestartPolicy,
  ServiceRuntimeEvent,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { NodesService } from '@/modules/nodes/nodes.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { ServiceAccessService } from '../access/service-access.service';
import { defaultRestartPolicy, restartPolicyInput } from './restart-policy';
import { setServiceDesiredState } from './restart-policy.store';
import { inferNotificationMetadata } from '@shared/types';
import { NotificationEmailService } from '@/modules/notifications/delivery/notification-email.service';

type EventRow = Omit<ServiceRuntimeEvent, 'occurredAt'> & { occurredAt: Date };
const kinds = [
  'STARTED',
  'STOPPED',
  'CRASHED',
  'OOM_KILLED',
  'START_FAILED',
  'RESTART_SCHEDULED',
  'RESTART_EXHAUSTED',
  'RESTART_BLOCKED',
];
const codes = [
  'EXIT_NONZERO',
  'OOM',
  'USER_STOP',
  'START_FAILED',
  'RETRY_LIMIT',
  'INSTALLATION_ACTIVE',
  'SOFTWARE_ACTIVE',
  'RECOVERY_REQUIRED',
  'OWNERSHIP_UNAVAILABLE',
  'DISK_LIMIT',
  'OUTCOME_UNKNOWN',
];

@Injectable()
export class ServiceOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ServiceAccessService,
    private readonly nodes: NodesService,
    private readonly agent: AgentWebSocketLifecycle,
    @Optional() private readonly notificationEmail?: NotificationEmailService,
  ) {}

  async available(
    tx: Pick<Prisma.TransactionClient, '$queryRaw'> = this.prisma,
  ) {
    const rows = await tx.$queryRaw<
      { ready: boolean }[]
    >`SELECT to_regclass('public."ServiceRuntimePolicy"') IS NOT NULL AND to_regclass('public."ServiceRuntimeEvent"') IS NOT NULL AS ready`;
    return rows[0]?.ready === true;
  }

  async read(
    actor: number,
    id: string,
    administrative = false,
    cursor?: string,
  ): Promise<ServiceOperationsView> {
    const access = await this.access.require(
      actor,
      id,
      'service:operations:view',
      { administrative },
    );
    const canManage = administrative
      ? !!(await this.prisma.userRole.findFirst({
          where: {
            userId: actor,
            role: { permissions: { some: { name: 'service:manage:any' } } },
          },
          select: { roleId: true },
        }))
      : access.permissions.includes('service:operations:manage');
    const service = await this.prisma.service.findUniqueOrThrow({
      where: { id },
      select: { nodeId: true },
    });
    const agentReady =
      !!service.nodeId &&
      this.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.operations.v1');
    if (!(await this.available()))
      return {
        available: false,
        agentReady,
        canManage,
        policy: defaultRestartPolicy(id),
        events: [],
        nextCursor: null,
      };
    if (
      cursor &&
      !/^\d{4}-\d{2}-\d{2}T[^|]{1,40}\|[A-Za-z0-9_-]{1,80}$/.test(cursor)
    )
      throw new BadRequestException('SERVICE_RUNTIME_CURSOR_INVALID');
    const [date, eventId] = cursor?.split('|') ?? [];
    if (date && !Number.isFinite(Date.parse(date)))
      throw new BadRequestException('SERVICE_RUNTIME_CURSOR_INVALID');
    const policies = await this.prisma.$queryRaw<
      ServiceRestartPolicy[]
    >`SELECT * FROM "ServiceRuntimePolicy" WHERE "serviceId"=${id}`;
    const events = await this.prisma.$queryRaw<EventRow[]>(
      Prisma.sql`SELECT "id","serviceId","kind","occurredAt","exitCode","oomKilled","manual","attempt","code" FROM "ServiceRuntimeEvent" WHERE "serviceId"=${id} ${date ? Prisma.sql`AND ("occurredAt", "id") < (${new Date(date)}, ${eventId})` : Prisma.empty} ORDER BY "occurredAt" DESC,"id" DESC LIMIT 51`,
    );
    const last = events.length > 50 ? events[49] : null;
    return {
      available: true,
      agentReady,
      canManage,
      policy: policies[0] ?? defaultRestartPolicy(id),
      events: events
        .slice(0, 50)
        .map((e) => ({ ...e, occurredAt: e.occurredAt.toISOString() })),
      nextCursor: last ? last.occurredAt.toISOString() + '|' + last.id : null,
    };
  }

  async update(
    actor: number,
    id: string,
    input: unknown,
    administrative = false,
  ) {
    const value = restartPolicyInput(input);
    return this.prisma.$transaction(async (tx) => {
      await this.access.require(
        actor,
        id,
        'service:operations:manage',
        { administrative },
        tx,
      );
      if (!(await this.available(tx)))
        throw new ServiceUnavailableException(
          'SERVICE_OPERATIONS_MIGRATION_REQUIRED',
        );
      const service = await tx.service.findUniqueOrThrow({
        where: { id },
        select: { nodeId: true },
      });
      if (
        value.enabled &&
        (!service.nodeId ||
          !this.agent
            .getNodeCapabilities(service.nodeId)
            .includes('service.operations.v1'))
      )
        throw new ConflictException('SERVICE_OPERATIONS_AGENT_UNAVAILABLE');
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      await this.access.require(
        actor,
        id,
        'service:operations:manage',
        { administrative },
        tx,
      );
      const current = await tx.$queryRaw<
        ServiceRestartPolicy[]
      >`SELECT * FROM "ServiceRuntimePolicy" WHERE "serviceId"=${id}`;
      if ((current[0]?.version ?? 0) !== value.expectedVersion)
        throw new ConflictException('SERVICE_RESTART_POLICY_CONFLICT');
      await tx.$executeRaw`INSERT INTO "ServiceRuntimePolicy" ("serviceId","enabled","maxAttempts","initialDelaySeconds","maxDelaySeconds","resetAfterSeconds","updatedAt") VALUES (${id},${value.enabled},${value.maxAttempts},${value.initialDelaySeconds},${value.maxDelaySeconds},${value.resetAfterSeconds},CURRENT_TIMESTAMP) ON CONFLICT ("serviceId") DO UPDATE SET "enabled"=EXCLUDED."enabled","maxAttempts"=EXCLUDED."maxAttempts","initialDelaySeconds"=EXCLUDED."initialDelaySeconds","maxDelaySeconds"=EXCLUDED."maxDelaySeconds","resetAfterSeconds"=EXCLUDED."resetAfterSeconds","version"="ServiceRuntimePolicy"."version"+1,"updatedAt"=CURRENT_TIMESTAMP`;
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'SERVICE_UPDATED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: { fields: ['runtime.restartPolicy'] },
        },
      });
      return { saved: true };
    });
  }

  /** Called before dispatching a user command, including STOP/KILL from schedules. */
  async setDesiredState(
    id: string,
    state: 'RUNNING' | 'STOPPED',
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    await setServiceDesiredState(tx, id, state);
  }

  async nodePolicies(nodeId: string, token: string) {
    if (!(await this.nodes.authenticateNode(nodeId, token)))
      throw new ForbiddenException();
    if (!(await this.available())) return { available: false, policies: [] };
    const policies = await this.prisma.$queryRaw<
      ServiceRestartPolicy[]
    >`SELECT s."id" AS "serviceId",COALESCE(p."enabled",false) AS "enabled",COALESCE(p."desiredState",'STOPPED') AS "desiredState",COALESCE(p."maxAttempts",3) AS "maxAttempts",COALESCE(p."initialDelaySeconds",10) AS "initialDelaySeconds",COALESCE(p."maxDelaySeconds",300) AS "maxDelaySeconds",COALESCE(p."resetAfterSeconds",600) AS "resetAfterSeconds",COALESCE(p."version",0) AS "version" FROM "Service" s LEFT JOIN "ServiceRuntimePolicy" p ON s."id"=p."serviceId" WHERE s."nodeId"=${nodeId} AND s."installStatus"='INSTALLED'`;
    return { available: true, policies };
  }

  async ingest(nodeId: string, token: string, input: unknown) {
    if (!(await this.nodes.authenticateNode(nodeId, token)))
      throw new ForbiddenException();
    if (!Array.isArray(input) || input.length > 100)
      throw new BadRequestException('SERVICE_RUNTIME_EVENTS_INVALID');
    if (!(await this.available()))
      throw new ServiceUnavailableException(
        'SERVICE_OPERATIONS_MIGRATION_REQUIRED',
      );
    const events = input.map((raw) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new BadRequestException('SERVICE_RUNTIME_EVENTS_INVALID');
      const e = raw as ServiceRuntimeEvent;
      if (
        Object.keys(e).some(
          (k) =>
            ![
              'id',
              'serviceId',
              'kind',
              'occurredAt',
              'exitCode',
              'oomKilled',
              'manual',
              'attempt',
              'code',
            ].includes(k),
        ) ||
        typeof e.id !== 'string' ||
        !/^[A-Za-z0-9_-]{1,80}$/.test(e.id) ||
        typeof e.serviceId !== 'string' ||
        !/^[A-Za-z0-9_-]{1,64}$/.test(e.serviceId) ||
        !kinds.includes(e.kind) ||
        typeof e.occurredAt !== 'string' ||
        !Number.isFinite(Date.parse(e.occurredAt)) ||
        Date.parse(e.occurredAt) > Date.now() + 60000 ||
        Date.parse(e.occurredAt) < Date.now() - 30 * 86400000 ||
        (e.exitCode !== null &&
          (!Number.isInteger(e.exitCode) ||
            e.exitCode < 0 ||
            e.exitCode > 255)) ||
        typeof e.oomKilled !== 'boolean' ||
        typeof e.manual !== 'boolean' ||
        !Number.isInteger(e.attempt) ||
        e.attempt < 0 ||
        e.attempt > 10 ||
        (e.code !== null && !codes.includes(e.code))
      )
        throw new BadRequestException('SERVICE_RUNTIME_EVENTS_INVALID');
      return e;
    });
    for (const e of events)
      await this.prisma.$transaction(async (tx) => {
        const service = await tx.service.findFirst({
          where: { id: e.serviceId, nodeId },
          select: { id: true, name: true, userId: true },
        });
        if (!service) throw new ForbiddenException();
        const inserted = await tx.$queryRaw<
          { id: string }[]
        >`INSERT INTO "ServiceRuntimeEvent" ("id","serviceId","kind","occurredAt","exitCode","oomKilled","manual","attempt","code") VALUES (${e.id},${e.serviceId},${e.kind},${new Date(e.occurredAt)},${e.exitCode},${e.oomKilled},${e.manual},${e.attempt},${e.code}) ON CONFLICT ("id") DO NOTHING RETURNING "id"`;
        if (!inserted.length) {
          const previous = await tx.$queryRaw<
            EventRow[]
          >`SELECT * FROM "ServiceRuntimeEvent" WHERE "id"=${e.id}`;
          const original = previous[0];
          if (
            !original ||
            original.serviceId !== e.serviceId ||
            original.kind !== e.kind ||
            original.occurredAt.getTime() !== Date.parse(e.occurredAt) ||
            original.exitCode !== e.exitCode ||
            original.oomKilled !== e.oomKilled ||
            original.manual !== e.manual ||
            original.attempt !== e.attempt ||
            original.code !== e.code
          )
            throw new ConflictException('SERVICE_RUNTIME_EVENT_CONFLICT');
        }
        if (
          inserted.length &&
          service.userId &&
          [
            'CRASHED',
            'OOM_KILLED',
            'START_FAILED',
            'RESTART_EXHAUSTED',
          ].includes(e.kind)
        ) {
          const notification = await tx.notification.create({
            data: {
              userId: service.userId,
              ...inferNotificationMetadata(
                'tyravex:runtime:v1:' +
                  JSON.stringify({
                    serviceId: e.serviceId,
                    serviceName: service.name.slice(0, 200),
                    kind: e.kind,
                  }),
              ),
              content:
                'tyravex:runtime:v1:' +
                JSON.stringify({
                  serviceId: e.serviceId,
                  serviceName: service.name.slice(0, 200),
                  kind: e.kind,
                  eventId: e.id,
                  exitCode: e.exitCode,
                  attempt: e.attempt,
                  code: e.code,
                }),
            },
          });
          await this.notificationEmail?.enqueue(notification, tx);
        }
      });
    return { accepted: events.map((e) => e.id) };
  }
}
