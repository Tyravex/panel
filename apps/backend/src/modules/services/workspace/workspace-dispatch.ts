import type { DelegatedWorkspaceAccess } from '@/modules/plugins/sdk/backend-plugin';
import { assertNodeNotUpdating } from '@/modules/nodes/updates/node-update-reservation';
import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';
import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { administrativeWorkspacePermissions } from '../access/deferred-actor.policy';
import {
  assertWorkspaceServicePermission,
  workspacePermissions,
} from '../access/workspace-access.policy';
import { encryptServiceEnvironment } from '../configuration/service-environment.crypto';
import { bindSoftwarePlan } from '../software/operations/software-binding';
import { failUnclaimedSoftware } from '../software/operations/software-dispatch-recovery';
import { assertSoftwareIdle } from '../software/operations/software-reservation';
import type { WorkspaceBrokerContext } from './workspace-broker.types';
import {
  isWorkspaceRead,
  validateWorkspaceRequest,
  WORKSPACE_READS,
} from './workspace-contract';
import type { WorkspaceTimingObserver } from './workspace-timing';

/** Reserves and dispatches through the existing journal; uncertain mutations are never replayed. */
export async function executeWorkspaceOperation(
  context: WorkspaceBrokerContext,
  actorId: number,
  serviceId: string,
  operation: string,
  args: Record<string, unknown> = {},
  administrative = false,
  scheduleRunId?: string,
  delegatedAccess?: DelegatedWorkspaceAccess,
  timing?: WorkspaceTimingObserver,
  administrativeRequired?: readonly string[],
): Promise<Record<string, unknown>> {
  validateWorkspaceRequest(operation, args);
  if (!isWorkspaceRead(operation)) context.invalidate(serviceId);
  if (context.waiting.size >= 64)
    throw new ServiceUnavailableException('Workspace is busy');
  const id = randomUUID();
  const preparedAt = performance.now();
  const row = await context.prisma.$transaction(async (tx) => {
    if (delegatedAccess)
      await context.plugins.lockWorkspace(tx, delegatedAccess);
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
    const service = await tx.service.findUnique({ where: { id: serviceId } });
    if (!service) throw new NotFoundException('Service not found');
    if (!delegatedAccess)
      await assertWorkspaceServicePermission(
        tx,
        actorId,
        serviceId,
        operation,
        args,
        administrative,
      );
    if (delegatedAccess)
      await context.plugins.authorizeWorkspace(
        tx,
        actorId,
        serviceId,
        operation,
        args,
        delegatedAccess,
        true,
        id,
      );
    if (service.installStatus !== 'INSTALLED' || !service.nodeId)
      throw new ConflictException(
        'Service environment must be installed first',
      );
    if (!isWorkspaceRead(operation))
      await assertNodeNotUpdating(tx, service.nodeId);
    const sessionId = context.agent.getNodeSessionId(service.nodeId);
    if (
      !sessionId ||
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.workspace.v1')
    )
      throw new ConflictException('AGENT_WORKSPACE_UNAVAILABLE');
    if (
      operation === 'rust.wipe' &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.steamcmd.rust.v1')
    )
      throw new ConflictException('RUST_WIPE_AGENT_REQUIRED');
    if (
      ['runtime.input', 'runtime.console'].includes(operation) &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.console.input.v1')
    )
      throw new ConflictException('SERVICE_CONSOLE_INPUT_UNAVAILABLE');
    if (
      (['backup.check', 'backup.prune'].includes(operation) ||
        (operation === 'backup.create' && args.backupProvider === 'restic')) &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.backups.storage.v1')
    )
      throw new ConflictException('BACKUP_ENGINE_UNAVAILABLE');
    if (
      operation.startsWith('software.') &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.software.v1')
    )
      throw new ConflictException('SOFTWARE_AGENT_UNAVAILABLE');
    if (
      operation.startsWith('minecraft.') &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.minecraft.tools.v1')
    )
      throw new ConflictException('MC_AGENT_UNAVAILABLE');
    if (
      operation === 'runtime.metrics' &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.metrics.v1')
    )
      throw new ConflictException('AGENT_METRICS_UNAVAILABLE');
    if (
      ['runtime.logs', 'runtime.preflight', 'runtime.network'].includes(
        operation,
      ) &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.runtime.reads.v2')
    )
      throw new ConflictException('AGENT_RUNTIME_READS_UNAVAILABLE');
    if (
      [
        'files.copy',
        'files.archive',
        'files.extract',
        'files.tree',
        'files.readChunk',
      ].includes(operation) &&
      !context.agent
        .getNodeCapabilities(service.nodeId)
        .includes('service.workspace.files.v2')
    )
      throw new ConflictException('AGENT_FILE_OPERATIONS_UNAVAILABLE');
    if (!isWorkspaceRead(operation)) {
      if (
        operation !== 'software.apply' &&
        operation !== 'minecraft.recovery.acknowledge'
      )
        await assertSoftwareIdle(tx, serviceId);
      await assertScheduleReservation(
        tx,
        serviceId,
        scheduleRunId,
        service.userId ?? undefined,
        service.nodeId,
      );
      if (
        await tx.job.count({
          where: {
            serviceId,
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
        })
      )
        throw new ConflictException('An operation is active');
      if (
        await tx.serviceWorkspaceOperation.count({
          where: {
            serviceId,
            operation: { notIn: [...WORKSPACE_READS] },
            status: { in: ['PREPARED', 'SENT', 'EXECUTING'] },
          },
        })
      )
        throw new ConflictException('A workspace mutation is active');
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_WORKSPACE_REQUESTED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: {
            requestId: id,
            operation,
            path: typeof args.path === 'string' ? args.path : null,
          },
        },
      });
    }
    const boundArgs =
      operation === 'software.apply'
        ? await bindSoftwarePlan(tx, actorId, service, args.planId, id)
        : operation === 'minecraft.recovery.acknowledge'
          ? {
              tool: {
                ...(args.tool as Record<string, unknown>),
                requestIds: (
                  await tx.serviceWorkspaceOperation.findMany({
                    where: {
                      serviceId,
                      operation: {
                        startsWith: 'minecraft.',
                        notIn: [...WORKSPACE_READS],
                      },
                      status: 'UNKNOWN',
                    },
                    select: { id: true },
                    take: 32,
                  })
                ).map((row) => row.id),
              },
            }
          : args;
    return tx.serviceWorkspaceOperation.create({
      data: {
        id,
        actorId,
        administrative,
        serviceId,
        nodeId: service.nodeId,
        sessionId,
        operation,
        status: 'SENT',
        expiresAt: new Date(
          Date.now() +
            (operation === 'software.apply' ||
            operation === 'rust.wipe' ||
            operation.startsWith('backup.')
              ? 960000
              : 180000),
        ),
        requestEncrypted: encryptServiceEnvironment(`workspace:${serviceId}`, {
          payload: JSON.stringify(boundArgs),
          access: JSON.stringify({
            ownerId: service.userId,
            required: workspacePermissions(operation, args),
            ...(administrative
              ? {
                  administrativeRequired:
                    administrativeRequired ??
                    administrativeWorkspacePermissions(operation, boundArgs),
                }
              : {}),
          }),
          ...(delegatedAccess
            ? {
                extension: JSON.stringify({
                  ...delegatedAccess,
                  ownerId: service.userId,
                  auditVersion: 2,
                }),
              }
            : {}),
        }),
      },
    });
  });
  timing?.('database', performance.now() - preparedAt);
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const sentAt = performance.now();
    const done = (error?: unknown, value?: Record<string, unknown>) => {
      if (!isWorkspaceRead(operation))
        for (const key of context.runtimeCache.keys())
          if (key.startsWith(`${serviceId}:`)) context.runtimeCache.delete(key);
      timing?.('agentRoundTrip', performance.now() - sentAt);
      if (error instanceof Error) reject(error);
      else if (error !== undefined)
        reject(new ServiceUnavailableException('WORKSPACE_OPERATION_FAILED'));
      else resolve(value ?? {});
    };
    const timer = setTimeout(
      () => {
        context.waiting.delete(id);
        void (
          operation === 'software.apply'
            ? failUnclaimedSoftware(context.prisma, id)
            : Promise.resolve()
        )
          .then(() =>
            context.prisma.serviceWorkspaceOperation.updateMany({
              where: { id, status: { in: ['SENT', 'EXECUTING'] } },
              data: { status: 'UNKNOWN', finishedAt: new Date() },
            }),
          )
          .then(async (changed) => {
            if (delegatedAccess && changed.count)
              await context.prisma.$transaction((tx) =>
                context.plugins.finishWorkspace(
                  tx,
                  delegatedAccess,
                  id,
                  'UNKNOWN',
                  'WORKSPACE_OUTCOME_UNKNOWN',
                ),
              );
          })
          .catch(() => {});
        done(
          new ConflictException(
            isWorkspaceRead(operation)
              ? 'WORKSPACE_TIMEOUT'
              : 'WORKSPACE_OUTCOME_UNKNOWN',
          ),
        );
      },
      operation === 'software.apply' ||
        operation === 'rust.wipe' ||
        operation.startsWith('backup.')
        ? 920000
        : ['files.copy', 'files.archive', 'files.extract'].includes(operation)
          ? 125000
          : 45000,
    );
    context.waiting.set(id, {
      resolve: (value) => done(undefined, value),
      reject: (error) => done(error),
      timer,
    });
    if (
      !context.agent.sendWorkspaceRequest(
        row.nodeId,
        row.sessionId,
        id,
        serviceId,
      )
    ) {
      clearTimeout(timer);
      context.waiting.delete(id);
      if (operation === 'software.apply') {
        void failUnclaimedSoftware(context.prisma, id)
          .catch(() => {})
          .then(() =>
            done(new ConflictException('AGENT_WORKSPACE_UNAVAILABLE')),
          );
        return;
      }
      void context.prisma.serviceWorkspaceOperation
        .updateMany({
          where: { id, status: 'SENT' },
          data: { status: 'FAILED', finishedAt: new Date() },
        })
        .then(async (changed) => {
          if (delegatedAccess && changed.count)
            await context.prisma.$transaction((tx) =>
              context.plugins.finishWorkspace(
                tx,
                delegatedAccess,
                id,
                'FAILED',
                'AGENT_WORKSPACE_UNAVAILABLE',
              ),
            );
        })
        .catch(() => {});
      done(new ConflictException('AGENT_WORKSPACE_UNAVAILABLE'));
    }
    // Read results are short lived; mutation records remain available for audit/reconciliation.
    void context.prisma.serviceWorkspaceOperation
      .deleteMany({
        where: {
          OR: [
            {
              operation: { in: [...WORKSPACE_READS] },
              createdAt: { lt: new Date(Date.now() - 300000) },
              status: { in: ['COMPLETED', 'FAILED', 'UNKNOWN'] },
            },
            {
              expiresAt: { lt: new Date(Date.now() - 7 * 86400000) },
              status: { in: ['COMPLETED', 'FAILED'] },
            },
          ],
        },
      })
      .catch(() => {});
  }).then((value) =>
    context.projectRuntimeResult(
      actorId,
      serviceId,
      operation,
      value,
      administrative,
      delegatedAccess,
      administrativeRequired,
    ),
  );
}
