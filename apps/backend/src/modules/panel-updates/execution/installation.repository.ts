import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma, type SystemTask } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type {
  PanelUpdateInstallation,
  PanelUpdateOperation,
  PanelUpdatePlan,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { updatePresentation } from './update-presentation';
const active = ['UPDATE_PENDING', 'UPDATE_RUNNING', 'UPDATE_UNKNOWN'];
export function updateView(row: SystemTask): PanelUpdateInstallation {
  const data = (row.payload ?? {}) as Record<string, unknown>,
    result = (row.result ?? {}) as Record<string, unknown>;
  const outcome = result.outcome as { backup?: { id?: unknown } } | undefined;
  return {
    id: row.id,
    operation: data.operation as PanelUpdateOperation,
    version: typeof data.version === 'string' ? data.version : '',
    status:
      row.status === 'UPDATE_PENDING'
        ? 'PENDING'
        : row.status === 'UPDATE_RUNNING'
          ? 'RUNNING'
          : row.status === 'UPDATE_DONE'
            ? 'SUCCEEDED'
            : row.status === 'UPDATE_UNKNOWN'
              ? 'UNKNOWN'
              : 'FAILED',
    phase: typeof result.phase === 'string' ? result.phase : 'QUEUED',
    progress: Number(result.progress ?? 0),
    error: row.errorCode,
    backupId:
      typeof outcome?.backup?.id === 'string' ? outcome.backup.id : null,
    plan: (result.plan as PanelUpdatePlan) ?? null,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    ...updatePresentation(
      result,
      typeof data.version === 'string' ? data.version : '',
    ),
  };
}
@Injectable()
export class PanelInstallationRepository {
  constructor(private readonly prisma: PrismaService) {}
  async list() {
    return (
      await this.prisma.systemTask.findMany({
        where: { kind: 'PANEL_UPDATE' },
        orderBy: { createdAt: 'desc' },
        take: 30,
      })
    ).map(updateView);
  }
  async enqueue(
    operation: PanelUpdateOperation,
    version: string,
    payload: Record<string, unknown>,
    actor?: { id: number; username: string },
    dedupeKey?: string,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847209, 1)::text`;
        if (
          await tx.systemTask.count({
            where: { kind: 'PANEL_UPDATE', status: { in: active } },
          })
        )
          throw new ConflictException('UPDATE_ALREADY_ACTIVE');
        const row = await tx.systemTask.create({
          data: {
            id: randomUUID(),
            kind: 'PANEL_UPDATE',
            status: 'UPDATE_PENDING',
            payload: {
              ...payload,
              operation,
              version,
            },
            actorId: actor?.id,
            actorName: actor?.username,
            dedupeKey,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: actor?.id,
            action: 'PANEL_UPDATE_REQUESTED',
            targetType: 'PANEL_SETTING',
            targetId: row.id,
            metadata: {
              operation,
              version,
              automatic: payload.automatic === true,
            },
          },
        });
        return updateView(row);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('UPDATE_ALREADY_REQUESTED');
      throw error;
    }
  }
  async plan(id: string, hash: string) {
    if (!/^[a-f0-9-]{36}$/.test(id))
      throw new BadRequestException('UPDATE_PLAN_REQUIRED');
    const row = await this.prisma.systemTask.findUnique({ where: { id } });
    const plan = (row?.result as Record<string, unknown> | null)?.plan as
      PanelUpdatePlan | undefined;
    if (
      row?.kind !== 'PANEL_UPDATE' ||
      row.status !== 'UPDATE_DONE' ||
      !plan ||
      plan.planHash !== hash ||
      plan.expiresAt < Date.now()
    )
      throw new BadRequestException('UPDATE_PLAN_EXPIRED');
    return plan;
  }
}
