import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { decryptServiceEnvironment } from '../../configuration/service-environment.crypto';
import type { SoftwarePlan } from '../software-plan.types';
import { object } from '../software-errors';
import { assertMinecraftIdle } from '../../minecraft/tools/minecraft-reservation';
import { softwareRecoveryChain } from './software-recovery-chain';
import { WORKSPACE_READS } from '../../workspace/workspace-contract';

export async function bindSoftwarePlan(
  tx: Prisma.TransactionClient,
  actorId: number,
  service: { id: string; nodeId: string | null; updatedAt: Date },
  planId: unknown,
  requestId: string,
) {
  await assertMinecraftIdle(tx, service.id);
  if (typeof planId !== 'string')
    throw new ForbiddenException('SOFTWARE_PLAN_INVALID');
  const op = await tx.serviceSoftwareOperation.findUnique({
    where: { id: planId },
  });
  if (
    !op ||
    op.serviceId !== service.id ||
    op.actorId !== actorId ||
    op.status !== 'PREPARED' ||
    op.phase !== 'APPROVED' ||
    op.expiresAt < new Date() ||
    op.expectedRevision.getTime() !== service.updatedAt.getTime() ||
    !object(op.plan)
  )
    throw new ConflictException('SOFTWARE_PLAN_EXPIRED');
  const plan = op.plan as unknown as SoftwarePlan;
  if (
    plan.payload.serviceId !== service.id ||
    plan.payload.nodeId !== service.nodeId
  )
    throw new ForbiddenException('SOFTWARE_PLAN_INVALID');
  const configuration = await tx.serviceEggConfiguration.findUnique({
    where: { serviceId: service.id },
  });
  if (configuration && configuration.updatedAt > op.createdAt)
    throw new ConflictException('SOFTWARE_REVISION_CHANGED');
  const current = await tx.service.findUniqueOrThrow({
    where: { id: service.id },
    include: { portAllocation: true, portReservations: true },
  });
  if (
    current.memoryMb !== plan.payload.resources.memoryMb ||
    current.cpuPercent !== plan.payload.resources.cpuPercent ||
    current.diskMb !== plan.payload.resources.diskMb
  )
    throw new ConflictException('SOFTWARE_REVISION_CHANGED');
  if (
    plan.payload.project.kind === 'minecraft' ||
    plan.payload.project.kind === 'steam'
  ) {
    const allocation = current.portAllocation;
    if (
      !allocation ||
      allocation.hostPort !== plan.payload.project.hostPort ||
      (allocation.bindIp === '0.0.0.0' ? undefined : allocation.bindIp) !==
        plan.payload.project.hostIp
    )
      throw new ConflictException('SOFTWARE_REVISION_CHANGED');
    if (
      plan.payload.project.kind === 'steam' &&
      !current.portReservations.some(
        (port) =>
          port.protocol === 'udp' &&
          port.hostPort === allocation.hostPort + 1 &&
          port.bindIp === allocation.bindIp,
      )
    )
      throw new ConflictException('SOFTWARE_REVISION_CHANGED');
  }
  if (
    plan.payload.network?.some(
      (binding) =>
        ![
          ...(current.portAllocation ? [current.portAllocation] : []),
          ...current.portReservations,
        ].some(
          (port) =>
            port.protocol === binding.protocol &&
            port.hostPort === binding.hostPort &&
            (port.bindIp === '0.0.0.0' ? undefined : port.bindIp) ===
              binding.hostIp,
        ),
    )
  )
    throw new ConflictException('SOFTWARE_REVISION_CHANGED');
  if (op.action !== 'ADOPT' && op.action !== 'RESTORE') {
    const egg = await tx.egg.findFirst({
      where: {
        id: plan.input.target.eggId,
        isEnabled: true,
        repository: { status: 'ENABLED' },
      },
      select: { key: true, version: true },
    });
    if (
      !egg ||
      egg.key !== plan.payload.egg.key ||
      egg.version !== plan.payload.egg.version
    )
      throw new ConflictException('SOFTWARE_EGG_INCOMPATIBLE');
  }
  if (
    await tx.serviceWorkspaceOperation.count({
      where: {
        serviceId: service.id,
        operation: {
          notIn: [...WORKSPACE_READS],
        },
        finishedAt: { gt: op.createdAt },
      },
    })
  )
    throw new ConflictException('SOFTWARE_REVISION_CHANGED');
  const competing = await tx.serviceSoftwareOperation.findMany({
    where: {
      serviceId: service.id,
      id: { not: op.id },
      OR: [
        { status: { in: ['EXECUTING', 'UNKNOWN'] } },
        { status: 'FAILED', phase: 'RECOVERY_REQUIRED' },
      ],
    },
  });
  const recoverable =
    op.action === 'RESTORE' && plan.restoreOperationId
      ? softwareRecoveryChain(competing, plan.restoreOperationId)
      : [];
  if (
    competing.some(
      (other) =>
        other.status === 'EXECUTING' || !recoverable.includes(other.id),
    )
  )
    throw new ConflictException('SOFTWARE_OPERATION_ACTIVE');
  const environment = decryptServiceEnvironment(
    service.id,
    configuration?.environmentEncrypted,
  );
  await tx.serviceSoftwareOperation.update({
    where: { id: op.id },
    data: {
      status: 'EXECUTING',
      phase: 'DISPATCH',
      progress: 5,
      workspaceRequestId: requestId,
    },
  });
  return { planId: op.id, plan, environment };
}

export async function projectSoftwareResult(
  tx: Prisma.TransactionClient,
  requestId: string,
  serviceId: string,
  result: Record<string, unknown>,
) {
  const operation = await tx.serviceSoftwareOperation.findUnique({
    where: { workspaceRequestId: requestId },
  });
  if (
    !operation ||
    operation.serviceId !== serviceId ||
    !['EXECUTING', 'UNKNOWN', 'FAILED'].includes(operation.status)
  )
    throw new ConflictException('SOFTWARE_OPERATION_CHANGED');
  const plan = operation.plan as unknown as SoftwarePlan;
  const data = object(result.data) ? result.data : {};
  if (
    (result.ok === true || data.planId !== undefined) &&
    data.planId !== operation.id
  )
    throw new ConflictException('SOFTWARE_RESULT_INVALID');
  const success = result.ok === true;
  const backupId =
    typeof data.backupId === 'string' && /^[a-f0-9-]{36}$/.test(data.backupId)
      ? data.backupId
      : null;
  if (success) {
    const target = plan.input.target;
    const family =
      plan.payload.project.kind === 'minecraft'
        ? 'minecraft'
        : plan.payload.project.kind === 'steam'
          ? 'steam'
          : plan.payload.catalog.install.mode;
    await tx.service.update({
      where: { id: serviceId },
      data: { eggId: target.eggId, dockerImage: plan.payload.runtime.image },
    });
    const configuration = {
      family,
      engine: target.engine,
      management: target.management,
      gameVersion: target.gameVersion ?? null,
      engineVersion: target.engineVersion ?? null,
      javaMajor:
        plan.payload.project.kind === 'minecraft'
          ? plan.payload.project.javaMajor
          : null,
      runtime: JSON.parse(
        JSON.stringify({ payload: plan.payload, artifact: plan.artifact }),
      ) as Prisma.InputJsonValue,
    };
    await tx.serviceSoftwareConfiguration.upsert({
      where: { serviceId },
      create: { serviceId, ...configuration },
      update: {
        ...configuration,
        detectedEngine: null,
        detectedVersion: null,
        detectedAt: null,
      },
    });
    if (plan.payload.project.kind === 'minecraft') {
      const p = plan.payload.project;
      await tx.serviceMinecraftConfiguration.update({
        where: { serviceId },
        data: {
          version: p.version,
          artifactUrl: p.url,
          artifactSha1: p.sha1,
          artifactBytes: p.bytes,
          javaMajor: p.javaMajor,
        },
      });
      await tx.serviceEggConfiguration.update({
        where: { serviceId },
        data: {
          runtimeVersion: String(p.javaMajor),
          profileId:
            p.softwareArtifact?.engine === 'arclight'
              ? p.softwareArtifact.loader!
              : null,
        },
      });
    }
    if (operation.action === 'RESTORE' && plan.restoreOperationId) {
      const pendingRecovery = await tx.serviceSoftwareOperation.findMany({
        where: {
          serviceId,
          OR: [
            { status: 'UNKNOWN' },
            { status: 'FAILED', phase: 'RECOVERY_REQUIRED' },
          ],
        },
      });
      await tx.serviceSoftwareOperation.updateMany({
        where: {
          id: {
            in: softwareRecoveryChain(pendingRecovery, plan.restoreOperationId),
          },
          serviceId,
          OR: [
            { status: 'UNKNOWN' },
            { status: 'FAILED', phase: 'RECOVERY_REQUIRED' },
          ],
        },
        data: {
          status: 'CANCELLED',
          phase: 'RECOVERED',
          finishedAt: new Date(),
        },
      });
    }
  }
  await tx.serviceSoftwareOperation.update({
    where: { id: operation.id },
    data: {
      status: success ? 'COMPLETED' : 'FAILED',
      phase: success
        ? 'COMPLETED'
        : data.recoveryRequired === true
          ? 'RECOVERY_REQUIRED'
          : 'FAILED',
      progress: success ? 100 : 0,
      backupId,
      errorCode: success
        ? null
        : typeof result.error === 'string' &&
            /^[A-Z_]{1,64}$/.test(result.error)
          ? result.error
          : 'SOFTWARE_EXECUTION_FAILED',
      finishedAt: new Date(),
    },
  });
}
