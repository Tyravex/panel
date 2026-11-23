import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

export const canCancelUnsentInstallation = (job: {
  type: string;
  status: string;
  queueJobId: string | null;
  agentCommands: {
    status: string;
    sentAt: Date | null;
    acceptedAt: Date | null;
    sessionId: string | null;
  }[];
}) =>
  job.type === 'INSTALL' &&
  ['PENDING', 'QUEUED'].includes(job.status) &&
  job.queueJobId === null &&
  job.agentCommands.every(
    (command) =>
      command.status === 'PREPARED' &&
      !command.sentAt &&
      !command.acceptedAt &&
      !command.sessionId,
  );

@Injectable()
export class ServiceInstallCancellationService {
  constructor(private readonly prisma: PrismaService) {}

  async cancel(actorId: number, serviceId: string, jobId: string) {
    return this.prisma.$transaction(async (tx) => {
      // Keep the Service -> Job -> AgentCommand lock order across cancellation and outcome projection.
      const services = await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      if (!services.length) throw new NotFoundException('Service not found');
      const jobs = await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "Job" WHERE "id" = ${jobId} AND "serviceId" = ${serviceId} FOR UPDATE`;
      if (!jobs.length) throw new NotFoundException('Service job not found');
      const job = await tx.job.findUnique({
        where: { id: jobId },
        include: { agentCommands: true },
      });
      if (!job || !canCancelUnsentInstallation(job))
        throw new ConflictException(
          'INSTALL_CANCELLATION_UNSAFE: command may have been sent or the job is no longer waiting',
        );
      const now = new Date();
      // This CAS competes directly with claimSend. Losing any claim rolls back the entire cancellation.
      const retired = await tx.agentCommand.updateMany({
        where: {
          jobId,
          status: 'PREPARED',
          sentAt: null,
          acceptedAt: null,
          sessionId: null,
        },
        data: {
          status: 'FAILED',
          finishedAt: now,
          errorCode: 'INSTALL_CANCELLED_BEFORE_SEND',
        },
      });
      if (retired.count !== job.agentCommands.length)
        throw new ConflictException(
          'INSTALL_CANCELLATION_UNSAFE: dispatch has already claimed the command',
        );
      const changed = await tx.job.updateMany({
        where: { id: jobId, serviceId, status: { in: ['PENDING', 'QUEUED'] } },
        data: {
          status: 'CANCELLED',
          finishedAt: now,
          errorMessage: 'INSTALL_CANCELLED_BEFORE_SEND',
        },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          'Installation changed; reload before cancelling',
        );
      await tx.service.updateMany({
        where: { id: serviceId, installStatus: 'INSTALLING' },
        data: { installStatus: 'DRAFT' },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_INSTALL_CANCELLED_BEFORE_SEND',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { jobId, retiredCommands: retired.count },
        },
      });
      return {
        id: job.id,
        type: job.type,
        status: 'CANCELLED' as const,
        progress: job.progress,
        createdAt: job.createdAt,
      };
    });
  }
}
