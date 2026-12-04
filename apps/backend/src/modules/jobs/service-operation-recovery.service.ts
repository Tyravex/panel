import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { assertDeferredServiceActor } from '@/modules/services/access/deferred-actor.policy';

@Injectable()
export class ServiceOperationRecoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: ServiceWorkspaceBroker,
    private readonly agent: AgentWebSocketLifecycle,
  ) {}

  async reconcile(userId: number, serviceId: string) {
    await assertDeferredServiceActor(this.prisma, userId);
    const access = await resolveServiceAccess(
      this.prisma,
      userId,
      serviceId,
      'service:view',
    );
    if (
      !access.permissions.some((key) =>
        [
          'service:power:start',
          'service:power:stop',
          'service:power:restart',
        ].includes(key),
      )
    )
      throw new ForbiddenException('SERVICE_PERMISSION_REQUIRED');
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId },
      select: { nodeId: true },
    });
    if (!service?.nodeId) throw new NotFoundException('Service not found');
    const nodeId = service.nodeId;
    const sessionId = this.agent.getNodeSessionId(nodeId);
    if (
      !sessionId ||
      !this.agent
        .getNodeCapabilities(nodeId)
        .includes('service.lifecycle-reconcile.v1')
    )
      throw new ConflictException('AGENT_RECONCILIATION_UNAVAILABLE');
    // This is a fresh transport query, never a cached runtime observation.
    const observation = await this.workspace.execute(
      userId,
      serviceId,
      'runtime.command-status',
      {},
    );
    if (observation.lifecycleIdle !== true)
      throw new ConflictException('AGENT_OPERATION_STILL_ACTIVE');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const current = await tx.service.findFirst({
        where: { id: serviceId, nodeId },
      });
      if (!current) throw new NotFoundException('Service not found');
      if (this.agent.getNodeSessionId(nodeId) !== sessionId)
        throw new ConflictException('AGENT_SESSION_CHANGED');
      const jobs = await tx.job.findMany({
        where: {
          serviceId,
          status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
        },
        include: { agentCommands: true },
      });
      if (jobs.length !== 1)
        throw new ConflictException('SERVICE_OPERATION_NOT_RECONCILABLE');
      const job = jobs[0];
      if (
        !['START', 'STOP', 'RESTART'].includes(job.type) ||
        job.agentCommands.length !== 1 ||
        job.agentCommands[0].status !== 'UNKNOWN'
      )
        throw new ConflictException('SERVICE_OPERATION_NOT_RECONCILABLE');
      await assertDeferredServiceActor(tx, userId);
      const currentAccess = await resolveServiceAccess(
        tx,
        userId,
        serviceId,
        `service:power:${job.type.toLowerCase()}`,
      );
      if (currentAccess.ownerId !== access.ownerId)
        throw new ConflictException('SERVICE_OPERATION_NOT_RECONCILABLE');
      if (
        await tx.agentCommand.count({
          where: { nodeId, status: { in: ['PREPARED', 'SENT', 'ACCEPTED'] } },
        })
      )
        throw new ConflictException('AGENT_OPERATION_STILL_ACTIVE');
      if (
        await tx.serviceWorkspaceOperation.count({
          where: {
            serviceId,
            operation: { notIn: [...WORKSPACE_READS] },
            status: { in: ['PREPARED', 'SENT', 'EXECUTING'] },
          },
        })
      )
        throw new ConflictException('AGENT_OPERATION_STILL_ACTIVE');
      // Preserve UNKNOWN as historical truth. Cancel tracking, never replay the command.
      await tx.job.update({
        where: { id: job.id },
        data: {
          status: 'CANCELLED',
          finishedAt: new Date(),
          errorMessage: 'SERVICE_OPERATION_RECONCILED',
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'SERVICE_OPERATION_RECONCILED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: {
            jobId: job.id,
            commandId: job.agentCommands[0].id,
            observation: 'AGENT_LIFECYCLE_IDLE',
          },
        },
      });
      return { reconciled: true };
    });
  }
}
