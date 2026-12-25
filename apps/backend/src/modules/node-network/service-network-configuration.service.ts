import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { resolveEggNetwork, type EggManifest } from '@shared/types';
import { networkActivity } from './network-activity';
import { assertTransferIdle } from '@/modules/services/transfers/transfer-reservation';
import { allocatePortGroup } from './service-port-allocator';
import { assertDomainPortChange } from '@/modules/domains/policy/domain-allocation-lock';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';
import { object } from '@/modules/domains/policy/domain-validation';

@Injectable()
export class ServiceNetworkConfigurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: ServiceWorkspaceBroker,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}

  async save(
    actorId: number,
    serviceId: string,
    input: unknown,
    ownerId?: number,
  ) {
    if (ownerId !== undefined)
      throw new ForbiddenException('NETWORK_ADMIN_MANAGED');
    const value = object(input, [
      'expectedUpdatedAt',
      'enabled',
      'hostPort',
      'addressId',
    ]);
    if (
      typeof value.enabled !== 'boolean' ||
      typeof value.expectedUpdatedAt !== 'string' ||
      !Number.isFinite(Date.parse(value.expectedUpdatedAt)) ||
      (value.addressId !== undefined &&
        (typeof value.addressId !== 'string' ||
          !value.addressId ||
          value.addressId.length > 100)) ||
      (value.hostPort !== undefined &&
        (!Number.isSafeInteger(value.hostPort) ||
          Number(value.hostPort) < 1024 ||
          Number(value.hostPort) > 65535))
    )
      throw new BadRequestException('NETWORK_INVALID_INPUT');
    const original = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        ...(ownerId === undefined ? {} : { userId: ownerId }),
      },
      select: { nodeId: true, installStatus: true, userId: true },
    });
    if (!original) throw new NotFoundException('NETWORK_SERVICE_NOT_FOUND');
    const session = original.nodeId
      ? this.agent.getNodeSessionId(original.nodeId)
      : undefined;
    let activity: string | undefined;
    if (original.installStatus === 'INSTALLED') {
      if (
        !original.nodeId ||
        !this.agent
          .getNodeCapabilities(original.nodeId)
          .includes('service.network.v1')
      )
        throw new ConflictException('NETWORK_AGENT_UNAVAILABLE');
      if (!session || !original.userId)
        throw new ConflictException('NETWORK_STOP_CONFIRMATION_REQUIRED');
      activity = await networkActivity(this.prisma, serviceId);
      const operation =
        original.nodeId &&
        this.agent
          .getNodeCapabilities(original.nodeId)
          .includes('service.metrics.v1')
          ? 'runtime.metrics'
          : 'runtime.status';
      const runtime = await this.workspace.execute(
        original.userId,
        serviceId,
        operation,
      );
      if (runtime.running !== false)
        throw new ConflictException('NETWORK_STOP_CONFIRMATION_REQUIRED');

      if (this.agent.getNodeSessionId(original.nodeId) !== session)
        throw new ConflictException('NETWORK_STOP_CONFIRMATION_REQUIRED');
    } else if (!['DRAFT', 'FAILED'].includes(original.installStatus))
      throw new ConflictException('NETWORK_CONFIGURATION_LOCKED');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      await assertTransferIdle(tx, serviceId);
      const service = await tx.service.findUnique({
        where: { id: serviceId },
        include: { egg: true },
      });
      if (!service || (ownerId !== undefined && service.userId !== ownerId))
        throw new NotFoundException('NETWORK_SERVICE_NOT_FOUND');
      if (
        service.updatedAt.toISOString() !== value.expectedUpdatedAt ||
        service.installStatus !== original.installStatus ||
        service.nodeId !== original.nodeId
      )
        throw new ConflictException('NETWORK_CONFIGURATION_CHANGED');
      if (!service.nodeId || !service.egg)
        throw new ConflictException('NETWORK_REQUIREMENTS_MISSING');
      if (
        service.installStatus === 'INSTALLED' &&
        (!session || this.agent.getNodeSessionId(service.nodeId) !== session)
      )
        throw new ConflictException('NETWORK_STOP_CONFIRMATION_REQUIRED');
      if (
        (await tx.job.count({
          where: {
            serviceId,
            status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
          },
        })) ||
        (await tx.serviceWorkspaceOperation.count({
          where: {
            serviceId,
            operation: { notIn: [...WORKSPACE_READS] },
            status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
          },
        })) ||
        (await tx.serviceScheduleRun.count({
          where: { serviceId, status: 'RUNNING' },
        }))
      )
        throw new ConflictException('NETWORK_CONFIGURATION_LOCKED');
      if (
        activity !== undefined &&
        (await networkActivity(tx, serviceId)) !== activity
      )
        throw new ConflictException('NETWORK_CONFIGURATION_CHANGED');
      const requirements = resolveEggNetwork(
        service.egg.manifest as unknown as EggManifest,
      );
      if (
        requirements.mode === 'none' ||
        (!value.enabled && requirements.mode === 'required')
      )
        throw new ConflictException('NETWORK_REQUIRED_BY_EGG');
      await assertDomainPortChange(tx, serviceId, !value.enabled);
      if (value.enabled) {
        const bindings = await allocatePortGroup(
          tx,
          serviceId,
          service.nodeId,
          requirements,
          value.hostPort as number | undefined,
          value.addressId as string | undefined,
        );
        if (
          service.installStatus === 'INSTALLED' &&
          bindings.some((binding) => binding.hostIp) &&
          !this.agent
            .getNodeCapabilities(service.nodeId)
            .includes('service.network.addresses.v1')
        )
          throw new ConflictException('NETWORK_AGENT_UNAVAILABLE');
      } else {
        await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id" = ${service.nodeId} FOR UPDATE`;
        await tx.servicePortAllocation.deleteMany({ where: { serviceId } });
        await tx.nodePortReservation.deleteMany({
          where: {
            serviceId,
            label: { in: requirements.ports.slice(1).map((port) => port.name) },
          },
        });
      }
      await tx.service.update({
        where: { id: serviceId },
        data: { updatedAt: new Date() },
      });
      await tx.serviceDomain.updateMany({
        where: { serviceId, status: { in: ['ACTIVE', 'ERROR'] } },
        data: { status: 'PENDING', checkedAt: null },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_NETWORK_CONFIGURED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { enabled: value.enabled === true },
        },
      });
    });
    return { saved: true };
  }
}
