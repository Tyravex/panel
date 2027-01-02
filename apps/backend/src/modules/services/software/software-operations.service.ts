import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../access/service-access.service';
import { ServiceWorkspaceBroker } from '../workspace/service-workspace.broker';
import {
  SoftwareViewService,
  publicSoftwareOperation,
} from './software-view.service';
import { exact, object, softwareError } from './software-errors';
import { projectSoftwareResult } from './operations/software-binding';
import { createHash } from 'node:crypto';
import { encryptServiceEnvironment } from '../configuration/service-environment.crypto';

@Injectable()
export class SoftwareOperationsService {
  constructor(
    private readonly db: PrismaService,
    private readonly views: SoftwareViewService,
    private readonly workspace: ServiceWorkspaceBroker,
  ) {}
  async apply(
    actorId: number,
    id: string,
    input: unknown,
    ownerId?: number,
    allowReset = true,
  ) {
    exact(input, ['planId', 'confirmation']);
    if (
      typeof input.planId !== 'string' ||
      typeof input.confirmation !== 'string'
    )
      softwareError('SOFTWARE_INVALID_REQUEST');
    const service = await this.views.service(
      id,
      ownerId,
      'service:software:manage',
    );
    const candidate = await this.db.serviceSoftwareOperation.findFirst({
      where: { id: input.planId, serviceId: id, actorId },
      select: { action: true },
    });
    if (candidate?.action === 'RESET' && !allowReset)
      softwareError('SOFTWARE_RESET_PERMISSION_REQUIRED');
    if (
      candidate?.action === 'RESET' &&
      ownerId !== undefined &&
      service.userId !== ownerId
    )
      softwareError('SOFTWARE_RESET_PERMISSION_REQUIRED');
    if (input.confirmation !== service.name)
      softwareError('SOFTWARE_CONFIRMATION_REQUIRED');
    const approved = await this.db.serviceSoftwareOperation.updateMany({
      where: {
        id: input.planId,
        serviceId: id,
        actorId,
        status: 'PREPARED',
        expiresAt: { gt: new Date() },
      },
      data: { phase: 'APPROVED' },
    });
    if (!approved.count) throw new ConflictException('SOFTWARE_PLAN_EXPIRED');
    try {
      await this.workspace.execute(
        actorId,
        id,
        'software.apply',
        { planId: input.planId },
        ownerId === undefined,
      );
    } catch (error) {
      // A lost HTTP response is not evidence that the agent stopped executing.
      await this.db.serviceSoftwareOperation.updateMany({
        where: { id: input.planId, status: 'EXECUTING' },
        data: {
          status: 'UNKNOWN',
          phase: 'UNKNOWN',
          errorCode: 'SOFTWARE_OUTCOME_UNKNOWN',
        },
      });
      throw error;
    }
    const result = await this.db.serviceSoftwareOperation.findUniqueOrThrow({
      where: { id: input.planId },
    });
    return publicSoftwareOperation(result);
  }
  async detect(actorId: number, id: string, ownerId?: number) {
    if (ownerId !== undefined)
      await resolveServiceAccess(
        this.db,
        ownerId,
        id,
        'service:software:manage',
      );
    const view = await this.views.get(id, ownerId, actorId);
    if (!view.storageReady || !view.agentReady || !view.installed)
      softwareError('SOFTWARE_UNAVAILABLE');
    const data = await this.workspace.execute(
      actorId,
      id,
      'software.detect',
      { force: true },
      ownerId === undefined,
    );
    if (
      !object(data) ||
      typeof data.engine !== 'string' ||
      ![
        'vanilla',
        'paper',
        'folia',
        'canvas',
        'spongevanilla',
        'arclight',
        'spigot',
        'purpur',
        'fabric',
        'quilt',
        'forge',
        'neoforge',
        'custom',
        'nodejs',
        'python',
        'valheim',
        'steam-game',
        'native-game',
        '7-days-to-die',
        'hytale',
      ].includes(data.engine)
    )
      softwareError('SOFTWARE_DETECTION_INVALID');
    const detectedVersion =
      typeof data.version === 'string' &&
      /^[A-Za-z0-9_.+-]{1,80}$/.test(data.version)
        ? data.version
        : null;
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      if (ownerId !== undefined)
        await resolveServiceAccess(tx, ownerId, id, 'service:software:manage');
      const current = await tx.service.findFirst({
        where: { id },
        select: { updatedAt: true },
      });
      if (
        !current ||
        current.updatedAt.toISOString() !== view.expectedUpdatedAt
      )
        throw new ConflictException('SOFTWARE_REVISION_CHANGED');
      const reported = data.softwareOperation;
      if (
        object(reported) &&
        typeof reported.id === 'string' &&
        reported.status === 'EXECUTING' &&
        reported.active === false &&
        typeof reported.backupId === 'string' &&
        /^[a-f0-9-]{36}$/.test(reported.backupId)
      ) {
        await tx.serviceSoftwareOperation.updateMany({
          where: {
            id: reported.id,
            serviceId: id,
            status: { in: ['EXECUTING', 'UNKNOWN'] },
          },
          data: {
            status: 'UNKNOWN',
            phase: 'UNKNOWN',
            backupId: reported.backupId,
            errorCode: 'SOFTWARE_OUTCOME_UNKNOWN',
          },
        });
        return;
      }
      if (
        object(reported) &&
        typeof reported.id === 'string' &&
        ['COMPLETED', 'FAILED'].includes(String(reported.status)) &&
        object(reported.result) &&
        object(reported.result.data) &&
        reported.result.data.planId === reported.id
      ) {
        const pending = await tx.serviceSoftwareOperation.findFirst({
          where: {
            id: reported.id,
            serviceId: id,
            status: { in: ['EXECUTING', 'UNKNOWN', 'FAILED'] },
          },
        });
        if (pending?.workspaceRequestId) {
          const result = reported.result;
          const encoded = JSON.stringify(result);
          await projectSoftwareResult(
            tx,
            pending.workspaceRequestId,
            id,
            result,
          );
          await tx.serviceWorkspaceOperation.updateMany({
            where: {
              id: pending.workspaceRequestId,
              serviceId: id,
              status: { in: ['SENT', 'EXECUTING', 'UNKNOWN'] },
            },
            data: {
              status: result.ok === true ? 'COMPLETED' : 'FAILED',
              resultHash: createHash('sha256').update(encoded).digest('hex'),
              resultEncrypted: encryptServiceEnvironment(`workspace:${id}`, {
                payload: encoded,
              }),
              requestEncrypted: encryptServiceEnvironment(`workspace:${id}`, {
                payload: JSON.stringify({
                  redacted: true,
                  operation: 'software.apply',
                }),
              }),
              finishedAt: new Date(),
            },
          });
        }
      }
      const pendingRecovery = await tx.serviceSoftwareOperation.count({
        where: {
          serviceId: id,
          OR: [
            { status: { in: ['EXECUTING', 'UNKNOWN'] } },
            { phase: 'RECOVERY_REQUIRED', status: 'FAILED' },
          ],
        },
      });
      if (pendingRecovery) return;
      const configured = await tx.serviceSoftwareConfiguration.findUnique({
        where: { serviceId: id },
      });
      const values = {
        detectedEngine: data.engine as string,
        detectedVersion,
        detectedAt: new Date(),
        ...(data.changed === true ||
        data.engine !== (configured?.engine ?? view.identity.engine)
          ? { management: 'CUSTOM' }
          : {}),
      };
      await tx.serviceSoftwareConfiguration.upsert({
        where: { serviceId: id },
        create: {
          serviceId: id,
          family: view.identity.family,
          engine: view.identity.engine,
          management: view.identity.management,
          gameVersion: view.identity.gameVersion,
          javaMajor: view.identity.javaMajor,
          runtime: {},
          ...values,
        },
        update: values,
      });
    });
    this.workspace.invalidate(id);
    return this.views.get(id, ownerId, actorId);
  }
}
