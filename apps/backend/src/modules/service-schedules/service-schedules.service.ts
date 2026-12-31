import { loadScheduleHistory, runSummary } from './schedule-history';
import { resolveServiceAccess } from '../services/access/service-access.service';
import { saveScheduleAuthor, schedulePermissions } from './schedule-access';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { nextOccurrence, validateSchedule } from './schedule-time';

const fields = [
  'name',
  'action',
  'cadence',
  'timezone',
  'at',
  'time',
  'days',
  'stopForBackup',
  'resumeAfterBackup',
  'enabled',
  'version',
  'wipeConfirmed',
];
@Injectable()
export class ServiceSchedulesService {
  constructor(private readonly prisma: PrismaService) {}
  async list(actorId: number, serviceId: string, administrative = false) {
    await resolveServiceAccess(
      this.prisma,
      actorId,
      serviceId,
      'service:schedules:view',
      administrative,
    );
    if (
      !(await this.prisma.service.findFirst({
        where: {
          id: serviceId,
        },
        select: { id: true },
      }))
    )
      throw new NotFoundException('Service not found');
    const rows = await this.prisma.serviceSchedule.findMany({
      where: { serviceId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: {
        runs: {
          select: runSummary,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
    });
    return {
      schedules: rows.map(({ runs, ...schedule }) => ({
        ...schedule,
        lastRun: runs[0] ?? null,
      })),
      limit: 20,
      rustWipeAvailable: !!(await this.prisma.service.findFirst({
        where: {
          id: serviceId,
          egg: { key: 'tyravex.rust.vanilla' },
          eggConfiguration: { profileId: 'auto-wipe' },
        },
        select: { id: true },
      })),
    };
  }
  history(
    actorId: number,
    serviceId: string,
    query: Record<string, unknown>,
    administrative = false,
  ) {
    return loadScheduleHistory(
      this.prisma,
      actorId,
      serviceId,
      query,
      administrative,
    );
  }

  async save(
    actorId: number,
    serviceId: string,
    body: unknown,
    id?: string,
    administrative = false,
  ) {
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => !fields.includes(key))
    )
      throw new BadRequestException('INVALID_SCHEDULE');
    const raw = body as Record<string, unknown>;
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({
        where: { id: serviceId },
        select: {
          userId: true,
          installStatus: true,
          egg: { select: { key: true } },
          eggConfiguration: { select: { profileId: true } },
        },
      });
      if (!service?.userId) throw new NotFoundException('Service not found');
      if (service.installStatus !== 'INSTALLED')
        throw new ConflictException('SERVICE_NOT_INSTALLED');
      if (
        !id &&
        (await tx.serviceSchedule.count({
          where: { serviceId, deletedAt: null },
        })) >= 20
      )
        throw new ConflictException('SCHEDULE_LIMIT_REACHED');
      const previous = id
        ? await tx.serviceSchedule.findFirst({
            where: { id, serviceId, deletedAt: null },
          })
        : null;
      if (id && !previous) throw new NotFoundException('Schedule not found');
      if (
        previous &&
        (raw.version !== previous.version ||
          previous.ownerId !== service.userId)
      )
        throw new ConflictException('SCHEDULE_CHANGED');
      if (
        previous &&
        !Object.keys(raw).every((key) =>
          ['enabled', 'version'].includes(key),
        ) &&
        (await tx.serviceScheduleRun.count({
          where: { scheduleId: id, status: 'RUNNING' },
        }))
      )
        throw new ConflictException('SCHEDULE_RUNNING');
      const merged = { ...previous, ...raw };
      if (merged.at instanceof Date)
        merged.at = merged.at.toISOString() as never;
      // Pausing a completed one-shot keeps its original date; re-enabling needs a future date.
      const now = new Date();
      const validateAt =
        merged.cadence === 'ONCE' && merged.enabled === false && previous?.at
          ? new Date(previous.at.getTime() - 1)
          : now;
      const input = validateSchedule(merged, validateAt);
      if (input.action.startsWith('RUST_WIPE_')) {
        if (
          service.egg?.key !== 'tyravex.rust.vanilla' ||
          service.eggConfiguration?.profileId !== 'auto-wipe'
        )
          throw new ConflictException('RUST_WIPE_PROFILE_REQUIRED');
        if (input.enabled && raw.wipeConfirmed !== true)
          throw new BadRequestException('RUST_WIPE_CONFIRMATION_REQUIRED');
      }
      await resolveServiceAccess(
        tx,
        actorId,
        serviceId,
        schedulePermissions(input),
        administrative,
      );
      const data = {
        ...input,
        ownerId: service.userId,
        nextRunAt: input.enabled ? nextOccurrence(input, now) : null,
      };
      const schedule = previous
        ? await tx.serviceSchedule.update({
            where: { id },
            data: { ...data, version: { increment: 1 } },
          })
        : await tx.serviceSchedule.create({ data: { ...data, serviceId } });
      await saveScheduleAuthor(
        tx,
        schedule.id,
        administrative ? service.userId : actorId,
        service.userId,
      );
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: previous
            ? 'SERVICE_SCHEDULE_UPDATED'
            : 'SERVICE_SCHEDULE_CREATED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { scheduleId: schedule.id, action: input.action },
        },
      });
      return schedule;
    });
  }
  async remove(
    actorId: number,
    serviceId: string,
    id: string,
    version: number,
    administrative = false,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({
        where: { id: serviceId },
        select: { userId: true },
      });
      if (!service) throw new NotFoundException('Service not found');
      await resolveServiceAccess(
        tx,
        actorId,
        serviceId,
        'service:schedules:manage',
        administrative,
      );
      const schedule = await tx.serviceSchedule.findFirst({
        where: { id, serviceId, deletedAt: null },
      });
      if (!schedule) throw new NotFoundException('Schedule not found');
      if (schedule.version !== version)
        throw new ConflictException('SCHEDULE_CHANGED');
      if (
        await tx.serviceScheduleRun.count({
          where: { scheduleId: id, status: 'RUNNING' },
        })
      )
        throw new ConflictException('SCHEDULE_RUNNING');
      await tx.serviceSchedule.update({
        where: { id },
        data: {
          deletedAt: new Date(),
          enabled: false,
          nextRunAt: null,
          version: { increment: 1 },
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_SCHEDULE_DELETED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { scheduleId: id },
        },
      });
      return { ok: true };
    });
  }
}
