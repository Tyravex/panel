import { copyTransferArchives } from './transfer-copy';
import { cutoverTransfer } from './transfer-cutover';
import { awaitTransferOwnership } from './transfer-activation';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import type { ServiceTransfer } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { decryptServiceEnvironment } from '../configuration/service-environment.crypto';
import { TransferTransportService } from './transfer-transport.service';
import { TransferPlanService } from './transfer-plan.service';
import {
  transferError,
  transferObject,
  retargetTransferConfiguration,
  type TransferPlan,
} from './transfer-contract';

@Injectable()
export class TransferWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly workerId = randomUUID();
  private timer?: NodeJS.Timeout;
  private busy = false;
  private stopping = false;
  constructor(
    private readonly db: PrismaService,
    private readonly transport: TransferTransportService,
    private readonly plans: TransferPlanService,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}
  async onModuleInit() {
    if (
      process.env.SERVICE_TRANSFERS_ENABLED === 'false' ||
      !(await this.plans.ready())
    )
      return;
    this.timer = setInterval(() => {
      void this.tick().catch(() => {});
    }, 2000);
    this.timer.unref();
  }
  onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
  }
  async tick() {
    if (this.busy || this.stopping) return;
    this.busy = true;
    try {
      // Another backend instance may still own an operation. Expiry never replays it automatically.
      await this.db.serviceTransfer.updateMany({
        where: {
          status: 'RUNNING',
          heartbeatAt: { lt: new Date(Date.now() - 90000) },
        },
        data: {
          status: 'UNKNOWN',
          phase: 'RECOVERY_REQUIRED',
          errorCode: 'TRANSFER_OUTCOME_UNKNOWN',
        },
      });
      const candidate = await this.db.serviceTransfer.findFirst({
        where: { status: 'QUEUED' },
        orderBy: { createdAt: 'asc' },
      });
      if (!candidate) return;
      const claimed = await this.db.serviceTransfer.updateMany({
        where: { id: candidate.id, status: 'QUEUED' },
        data: {
          status: 'RUNNING',
          workerId: this.workerId,
          heartbeatAt: new Date(),
        },
      });
      if (!claimed.count) return;
      const heartbeat = setInterval(() => {
        void this.db.serviceTransfer
          .updateMany({
            where: {
              id: candidate.id,
              status: 'RUNNING',
              workerId: this.workerId,
            },
            data: { heartbeatAt: new Date() },
          })
          .catch(() => {});
      }, 10000);
      heartbeat.unref();
      try {
        await this.run(
          await this.db.serviceTransfer.findUniqueOrThrow({
            where: { id: candidate.id },
          }),
        );
      } catch (error) {
        const code =
          error instanceof Error && /^[A-Z_0-9]{1,95}$/.test(error.message)
            ? error.message
            : 'TRANSFER_OUTCOME_UNKNOWN';
        await this.db.serviceTransfer.updateMany({
          where: {
            id: candidate.id,
            status: 'RUNNING',
            workerId: this.workerId,
          },
          data: {
            status: 'UNKNOWN',
            phase: 'RECOVERY_REQUIRED',
            errorCode: code,
          },
        });
      } finally {
        clearInterval(heartbeat);
      }
    } finally {
      this.busy = false;
    }
  }
  private async current(id: string, allowCancellation = false) {
    if (this.stopping) transferError('TRANSFER_OUTCOME_UNKNOWN');
    const row = await this.db.serviceTransfer.findUniqueOrThrow({
      where: { id },
    });
    if (row.status !== 'RUNNING' || row.workerId !== this.workerId)
      transferError('TRANSFER_WORKER_CHANGED');
    if (row.cancelRequested && !allowCancellation)
      transferError('TRANSFER_CANCEL_REQUESTED');
    return row;
  }
  private async phase(id: string, phase: string) {
    await this.current(id);
    await this.db.serviceTransfer.updateMany({
      where: { id, status: 'RUNNING', workerId: this.workerId },
      data: { phase, heartbeatAt: new Date() },
    });
  }
  private step(
    row: ServiceTransfer,
    nodeId: string,
    name: string,
    input: Record<string, unknown>,
  ) {
    return this.transport.execute(row.id, nodeId, name, input, true);
  }
  private async run(row: ServiceTransfer) {
    if (row.cancelRequested) {
      await this.cancel(row);
      return;
    }
    try {
      if (!row.cutoverAt) {
        const service = await this.db.service.findUniqueOrThrow({
          where: { id: row.serviceId },
          include: { eggConfiguration: true, softwareConfiguration: true },
        });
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
        const source: unknown = JSON.parse(
          decryptServiceEnvironment(
            `transfer:${row.serviceId}`,
            row.stateEncrypted,
          ).payload,
        );
        if (!transferObject(source) || !transferObject(source.configuration))
          transferError('TRANSFER_STATE_INVALID');
        const incoming = structuredClone(source);
        incoming.nodeId = row.targetNodeId;
        incoming.configuration = retargetTransferConfiguration(
          source.configuration,
          row.targetNodeId,
          plan.targetPorts,
          plan.targetAdvertisedIp,
        );
        await this.phase(row.id, 'PREPARING');
        await this.step(row, row.targetNodeId, 'target-prepare', {
          action: 'prepare',
          state: incoming,
          copyBackups: row.copyBackups,
        });
        await this.phase(row.id, 'STOPPING');
        await this.step(row, row.sourceNodeId, 'source-freeze', {
          action: 'freeze',
        });
        await copyTransferArchives(
          {
            db: this.db,
            workerId: this.workerId,
            current: (id) => this.current(id),
            phase: (id, phase) => this.phase(id, phase),
            step: (row, node, name, input) => this.step(row, node, name, input),
          },
          row,
        );
        await this.phase(row.id, 'PREPARING');
        const values = decryptServiceEnvironment(
          row.serviceId,
          service.eggConfiguration?.environmentEncrypted,
        );
        const adopted = await this.step(row, row.targetNodeId, 'target-adopt', {
          action: 'adopt',
          environment: values,
        });
        if (adopted.adopted !== true || adopted.running !== false)
          transferError('TRANSFER_TARGET_NOT_STOPPED');
        await this.phase(row.id, 'CUTOVER');
        await cutoverTransfer(this.db, row, this.workerId);
        row = await this.current(row.id);
      }
      await this.phase(row.id, 'ACTIVATING');
      // Reconnect only the two agents to refresh ownership immediately. Service containers keep their state.
      this.agent.disconnectNode(row.sourceNodeId);
      this.agent.disconnectNode(row.targetNodeId);
      const alreadyActivated = await awaitTransferOwnership(
        row,
        this.agent,
        () => this.current(row.id),
        (name) =>
          this.step(row, row.targetNodeId, name, { action: 'authorize' }),
      );
      // A persisted activation marker plus an ownership and stopped-state check can reconcile a lost final receipt.
      if (!alreadyActivated) {
        const activated = await this.step(
          row,
          row.targetNodeId,
          'target-activate',
          { action: 'activate' },
        );
        if (activated.activated !== true || activated.running !== false)
          transferError('TRANSFER_ACTIVATION_FAILED');
      }
      for (const nodeId of [row.sourceNodeId, row.targetNodeId]) {
        const cleaned = await this.step(row, nodeId, `cleanup:${nodeId}`, {
          action: 'cleanup',
        });
        if (cleaned.cleaned !== true)
          transferError('TRANSFER_CLEANUP_UNCONFIRMED');
      }
      await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${row.serviceId} FOR UPDATE`;
        const current = await tx.serviceTransfer.findUniqueOrThrow({
          where: { id: row.id },
        });
        if (
          current.status !== 'RUNNING' ||
          current.workerId !== this.workerId ||
          !current.cutoverAt
        )
          transferError('TRANSFER_STATE_CHANGED');
        await tx.serviceTransfer.update({
          where: { id: row.id },
          data: {
            status: 'COMPLETED',
            phase: 'COMPLETED',
            errorCode: null,
            finishedAt: new Date(),
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: row.actorId,
            action: 'SERVICE_TRANSFER_COMPLETED',
            targetType: 'SERVICE',
            targetId: row.serviceId,
            metadata: {
              transferId: row.id,
              sourceNodeId: row.sourceNodeId,
              targetNodeId: row.targetNodeId,
              running: false,
            },
          },
        });
      });
    } catch (error) {
      const current = await this.db.serviceTransfer.findUniqueOrThrow({
        where: { id: row.id },
      });
      if (current.cancelRequested && !current.cutoverAt) {
        await this.cancel(current);
        return;
      }
      throw error;
    }
  }
  private async cancel(row: ServiceTransfer) {
    await this.current(row.id, true);
    if (row.cutoverAt) transferError('TRANSFER_ALREADY_SWITCHED');
    await this.db.serviceTransfer.update({
      where: { id: row.id },
      data: { phase: 'CANCELLING' },
    });
    const aborted = await this.step(row, row.targetNodeId, 'target-abort', {
      action: 'abort',
    });
    if (aborted.aborted !== true) transferError('TRANSFER_CLEANUP_UNCONFIRMED');
    const released = await this.step(row, row.sourceNodeId, 'source-release', {
      action: 'release',
    });
    if (released.released !== true)
      transferError('TRANSFER_CLEANUP_UNCONFIRMED');
    const cleaned = await this.step(row, row.sourceNodeId, 'source-cleanup', {
      action: 'cleanup',
    });
    if (cleaned.cleaned !== true) transferError('TRANSFER_CLEANUP_UNCONFIRMED');
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${row.serviceId} FOR UPDATE`;
      const current = await tx.serviceTransfer.findUniqueOrThrow({
        where: { id: row.id },
      });
      if (
        current.cutoverAt ||
        current.workerId !== this.workerId ||
        current.status !== 'RUNNING'
      )
        transferError('TRANSFER_STATE_CHANGED');
      await tx.nodePortReservation.deleteMany({
        where: {
          serviceId: row.serviceId,
          label: { startsWith: `transfer:${row.id}:` },
        },
      });
      await tx.serviceTransfer.update({
        where: { id: row.id },
        data: {
          status: 'CANCELLED',
          phase: 'CANCELLED',
          finishedAt: new Date(),
          errorCode: null,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: row.actorId,
          action: 'SERVICE_TRANSFER_CANCELLED',
          targetType: 'SERVICE',
          targetId: row.serviceId,
          metadata: { transferId: row.id },
        },
      });
    });
  }
}
