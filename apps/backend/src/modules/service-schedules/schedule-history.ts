import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import { resolveServiceAccess } from '../services/access/service-access.service';

export const runSummary = {
  id: true,
  scheduledAt: true,
  finishedAt: true,
  status: true,
  errorCode: true,
  phase: true,
} satisfies Prisma.ServiceScheduleRunSelect;
export const runDetails = {
  ...runSummary,
  scheduleId: true,
  action: true,
  jobId: true,
  backupId: true,
  wasRunning: true,
  createdAt: true,
  schedule: { select: { name: true, timezone: true } },
} satisfies Prisma.ServiceScheduleRunSelect;
export async function loadScheduleHistory(
  prisma: PrismaService,
  actorId: number,
  serviceId: string,
  query: Record<string, unknown>,
  administrative = false,
) {
  await resolveServiceAccess(
    prisma,
    actorId,
    serviceId,
    'service:schedules:view',
    administrative,
  );
  if (
    Object.keys(query).some(
      (key) => !['status', 'action', 'cursor', 'scheduleId'].includes(key),
    ) ||
    Object.values(query).some(
      (value) => typeof value !== 'string' || value.length > 128,
    )
  )
    throw new BadRequestException('INVALID_HISTORY_FILTER');
  if (
    !(await prisma.service.findFirst({
      where: { id: serviceId },
      select: { id: true },
    }))
  )
    throw new NotFoundException('Service not found');
  if (
    (query.status &&
      !['RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED', 'UNKNOWN'].includes(
        query.status as string,
      )) ||
    (query.action &&
      !['RESTART', 'STOP', 'BACKUP', 'RUST_WIPE_MAP', 'RUST_WIPE_ALL'].includes(
        query.action as string,
      ))
  )
    throw new BadRequestException('INVALID_HISTORY_FILTER');
  const where: Prisma.ServiceScheduleRunWhereInput = {
    serviceId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.scheduleId ? { scheduleId: query.scheduleId } : {}),
  };
  if (
    query.cursor &&
    !(await prisma.serviceScheduleRun.findFirst({
      where: { ...where, id: query.cursor as string },
      select: { id: true },
    }))
  )
    throw new BadRequestException('INVALID_HISTORY_CURSOR');
  const rows = await prisma.serviceScheduleRun.findMany({
    where,
    select: runDetails,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 26,
    ...(query.cursor
      ? { cursor: { id: query.cursor as string }, skip: 1 }
      : {}),
  });
  return {
    runs: rows.slice(0, 25),
    nextCursor: rows.length > 25 ? rows[24].id : null,
  };
}
