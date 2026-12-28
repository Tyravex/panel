import { prepareTransferPreview } from './transfer-preflight';
import { assertNodeNotUpdating } from '@/modules/nodes/updates/node-update-reservation';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import {
  resolveEggNetwork,
  SERVICE_TRANSFER_CAPABILITY,
  type EggManifest,
  type ServiceTransferView,
} from '@shared/types';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';
import { assertDeferredServiceActor } from '../access/deferred-actor.policy';
import { assertSoftwareIdle } from '../software/operations/software-reservation';
import { WORKSPACE_READS } from '../workspace/workspace-contract';
import { TransferTransportService } from './transfer-transport.service';
import {
  exactTransferInput,
  transferError,
  publicTransfer,
  type TransferPlan,
  equalTransferPorts,
} from './transfer-contract';

@Injectable()
export class TransferPlanService {
  constructor(
    private readonly db: PrismaService,
    private readonly transport: TransferTransportService,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}
  async ready() {
    const result = await this.db.$queryRaw<
      { ready: boolean }[]
    >`SELECT to_regclass('public."ServiceTransfer"') IS NOT NULL AND to_regclass('public."ServiceTransferCommand"') IS NOT NULL AS ready`;
    return result[0]?.ready === true;
  }
  private async service(id: string) {
    const service = await this.db.service.findUnique({
      where: { id },
      include: {
        egg: true,
        eggConfiguration: true,
        softwareConfiguration: true,
        portAllocation: true,
        portReservations: true,
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    if (
      service.installStatus !== 'INSTALLED' ||
      !service.nodeId ||
      !service.egg
    )
      transferError('TRANSFER_SOURCE_UNAVAILABLE');
    return service;
  }
  async view(actorId: number, id: string): Promise<ServiceTransferView> {
    await assertDeferredServiceActor(this.db, actorId, [
      'service:read:any',
      'service:migrate:any',
    ]);
    const service = await this.db.service.findUnique({
      where: { id },
      select: { id: true, name: true, nodeId: true },
    });
    if (!service) throw new NotFoundException('Service not found');
    const nodes = await this.db.node.findMany({
      include: {
        addresses: {
          where: { isEnabled: true },
          select: { id: true, host: true, alias: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    const ready = await this.ready();
    const rows = ready
      ? await this.db.serviceTransfer.findMany({
          where: { serviceId: id },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
      : [];
    const history = rows.map((row) => publicTransfer(row, service.name));
    // Recent failed previews must not hide an older active reservation from recovery controls.
    const active = ready
      ? await this.db.serviceTransfer.findFirst({
          where: {
            serviceId: id,
            status: { in: ['QUEUED', 'RUNNING', 'UNKNOWN'] },
          },
        })
      : null;
    return {
      ready,
      history,
      active: active ? publicTransfer(active, service.name) : null,
      nodes: nodes.map((node) => ({
        id: node.id,
        name: node.name,
        addresses: node.addresses,
        connected: this.agent.isNodeConnected(node.id),
        capable: this.agent
          .getNodeCapabilities(node.id)
          .includes(SERVICE_TRANSFER_CAPABILITY),
      })),
    };
  }
  async idle(tx: Prisma.TransactionClient, id: string) {
    await assertSoftwareIdle(tx, id);
    const leases = await tx.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "ServiceSftpCredential" WHERE "serviceId"=${id} AND "leaseUntil">CURRENT_TIMESTAMP LIMIT 1`;
    if (leases.length) transferError('TRANSFER_SERVICE_BUSY');
    if (
      (await tx.job.count({
        where: {
          serviceId: id,
          status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
        },
      })) ||
      (await tx.serviceWorkspaceOperation.count({
        where: {
          serviceId: id,
          operation: { notIn: [...WORKSPACE_READS] },
          status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
        },
      })) ||
      (await tx.serviceScheduleRun.count({
        where: { serviceId: id, status: 'RUNNING' },
      }))
    )
      transferError('TRANSFER_SERVICE_BUSY');
  }
  async preview(actorId: number, id: string, input: unknown) {
    return prepareTransferPreview(
      {
        db: this.db,
        transport: this.transport,
        agent: this.agent,
        ready: () => this.ready(),
        service: (id) => this.service(id),
        idle: (tx, id) => this.idle(tx, id),
      },
      actorId,
      id,
      input,
    );
  }
  async apply(actorId: number, id: string, transferId: string, input: unknown) {
    exactTransferInput(input, ['confirmation']);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      await assertDeferredServiceActor(tx, actorId, [
        'service:read:any',
        'service:migrate:any',
      ]);
      const row = await tx.serviceTransfer.findFirst({
        where: {
          id: transferId,
          serviceId: id,
          actorId,
          status: 'PREPARED',
          expiresAt: { gt: new Date() },
        },
      });
      const service = await tx.service.findUnique({
        where: { id },
        include: {
          egg: true,
          eggConfiguration: true,
          softwareConfiguration: true,
        },
      });
      if (!row || !service || input.confirmation !== service.name)
        transferError('TRANSFER_CONFIRMATION_REQUIRED');
      const target = await tx.node.findUnique({
        where: { id: row.targetNodeId },
      });
      if (
        !target ||
        target.status === 'MAINTENANCE' ||
        !target.manualAllocationEnabled
      )
        transferError('TRANSFER_TARGET_UNAVAILABLE');
      for (const nodeId of [row.sourceNodeId, row.targetNodeId].sort())
        await assertNodeNotUpdating(tx, nodeId);
      for (const nodeId of [row.sourceNodeId, row.targetNodeId])
        if (
          !this.agent.isNodeConnected(nodeId) ||
          !this.agent
            .getNodeCapabilities(nodeId)
            .includes(SERVICE_TRANSFER_CAPABILITY)
        )
          transferError('TRANSFER_AGENT_UNAVAILABLE');
      const plan = row.plan as unknown as TransferPlan;
      if (
        service.nodeId !== row.sourceNodeId ||
        service.updatedAt.getTime() !== row.expectedRevision.getTime() ||
        (service.eggConfiguration?.updatedAt.toISOString() ?? null) !==
          plan.sourceConfigurationRevision ||
        (service.softwareConfiguration?.updatedAt.toISOString() ?? null) !==
          plan.sourceSoftwareRevision
      )
        transferError('TRANSFER_REVISION_CHANGED');
      await this.idle(tx, id);
      if (plan.targetPorts.length) {
        const actual = await allocatePortGroup(
          tx,
          id,
          row.targetNodeId,
          resolveEggNetwork(service.egg!.manifest as unknown as EggManifest),
          plan.targetPorts[0].hostPort,
          plan.addressId,
          true,
        );
        if (!equalTransferPorts(actual, plan.targetPorts))
          transferError('TRANSFER_PORTS_CHANGED');
        for (const port of actual)
          await tx.nodePortReservation.create({
            data: {
              nodeId: row.targetNodeId,
              serviceId: id,
              hostPort: port.hostPort,
              protocol: port.protocol,
              label: `transfer:${row.id}:${port.name}`,
              addressId: plan.addressId ?? null,
              bindIp: port.hostIp ?? '0.0.0.0',
            },
          });
      }
      await tx.serviceRuntimePolicy.updateMany({
        where: { serviceId: id },
        data: { desiredState: 'STOPPED', version: { increment: 1 } },
      });
      const queued = await tx.serviceTransfer.update({
        where: { id: row.id },
        data: { status: 'QUEUED', phase: 'RESERVING' },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_TRANSFER_REQUESTED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: {
            transferId: row.id,
            sourceNodeId: row.sourceNodeId,
            targetNodeId: row.targetNodeId,
            copyBackups: row.copyBackups,
          },
        },
      });
      return publicTransfer(queued, service.name);
    });
  }
  async control(
    actorId: number,
    id: string,
    transferId: string,
    action: 'cancel' | 'resume',
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      await assertDeferredServiceActor(tx, actorId, [
        'service:read:any',
        'service:migrate:any',
      ]);
      const row = await tx.serviceTransfer.findFirst({
        where: { id: transferId, serviceId: id },
        include: { service: { select: { name: true } } },
      });
      if (
        !row ||
        !['QUEUED', 'RUNNING', 'UNKNOWN', 'PREPARED'].includes(row.status)
      )
        transferError('TRANSFER_STATE_CHANGED');
      if (action === 'cancel' && row.cutoverAt)
        transferError('TRANSFER_ALREADY_SWITCHED');
      if (action === 'resume' && row.status !== 'UNKNOWN')
        transferError('TRANSFER_STATE_CHANGED');
      const data: Prisma.ServiceTransferUpdateInput =
        action === 'cancel'
          ? row.status === 'PREPARED'
            ? {
                status: 'CANCELLED',
                phase: 'CANCELLED',
                finishedAt: new Date(),
              }
            : {
                cancelRequested: true,
                ...(row.status === 'UNKNOWN'
                  ? { status: 'QUEUED', workerId: null }
                  : {}),
              }
          : { status: 'QUEUED', workerId: null, errorCode: null };
      // Recovery may be taken over by another authorized administrator after the original actor loses access.
      if (row.status === 'UNKNOWN') data.actor = { connect: { id: actorId } };
      const result = await tx.serviceTransfer.update({
        where: { id: transferId },
        data,
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action:
            action === 'cancel'
              ? 'SERVICE_TRANSFER_CANCEL_REQUESTED'
              : 'SERVICE_TRANSFER_RESUME_REQUESTED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: { transferId },
        },
      });
      return publicTransfer(result, row.service.name);
    });
  }
}
