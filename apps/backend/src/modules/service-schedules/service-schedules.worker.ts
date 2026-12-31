import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MaintenancePolicy } from '@/modules/system-settings/maintenance/maintenance.policy';
import type { ServiceScheduleRun } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceJobsService } from '@/modules/jobs/service-jobs.service';
import { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { scheduleNotification } from './schedule-notification';
import {
  scheduleActor,
  scheduleRunActor,
  saveRunAuthor,
} from './schedule-access';
import {
  localOccurrence,
  nextOccurrence,
  type ScheduleInput,
} from './schedule-time';

const active = ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] as const;
/** Advance persisted schedule phases; scheduler ticks coordinate work rather than replaying uncertain effects. */
@Injectable()
export class ServiceSchedulesWorker implements OnModuleInit, OnModuleDestroy {
  private readonly id = randomUUID();
  private timer?: NodeJS.Timeout;
  private busy = false;
  private stopped = false;
  private readonly activeNodes = new Set<string>();
  private readonly activeRuns = new Set<string>();
  private readonly logger = new Logger(ServiceSchedulesWorker.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: ServiceJobsService,
    private readonly workspace: ServiceWorkspaceBroker,
    private readonly notifications: NotificationsService,
    private readonly gateway: NotificationsGateway,
    @Optional() private readonly maintenance?: MaintenancePolicy,
  ) {}
  onModuleInit() {
    if (process.env.SERVICE_AGENT_COMMANDS_ENABLED !== 'true') return;
    this.timer = setInterval(() => void this.tick(), 5000);
    this.timer.unref();
  }
  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }
  async tick() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const expired = await this.prisma.serviceScheduleRun.findMany({
        where: { status: 'RUNNING', expiresAt: { lte: new Date() } },
        take: 20,
      });
      for (const run of expired) await this.expire(run);
      const running = await this.prisma.serviceScheduleRun.findMany({
        where: { status: 'RUNNING', workerId: this.id },
        take: 20,
        orderBy: { createdAt: 'asc' },
      });
      for (const run of running) {
        if (this.stopped) break;
        const node = run.nodeId ?? run.serviceId;
        if (
          this.activeRuns.has(run.id) ||
          this.activeNodes.has(node) ||
          this.activeNodes.size >= 8
        )
          continue;
        this.activeRuns.add(run.id);
        this.activeNodes.add(node);
        void this.advance(run)
          .catch(() =>
            this.logger.warn('Schedule phase could not be confirmed.'),
          )
          .finally(() => {
            this.activeRuns.delete(run.id);
            this.activeNodes.delete(node);
          });
      }
      if (this.stopped) return;
      if (await this.maintenance?.paused('schedules')) return;
      const due = await this.prisma.serviceSchedule.findMany({
        where: { enabled: true, nextRunAt: { lte: new Date() } },
        orderBy: { nextRunAt: 'asc' },
        take: 10,
        select: { id: true, serviceId: true },
      });
      for (const entry of due) {
        if (this.stopped) break;
        await this.claim(entry.id, entry.serviceId);
      }
    } catch {
      this.logger.warn(
        'Schedule coordination failed; uncertain operations will not be replayed.',
      );
    } finally {
      this.busy = false;
    }
  }
  // Lock the service before its schedule so concurrent claimers cannot start conflicting work.
  private async claim(id: string, serviceId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "ServiceSchedule" WHERE "id" = ${id} FOR UPDATE`;
      const schedule = await tx.serviceSchedule.findUnique({
        where: { id },
        include: { service: true, owner: { select: { isActive: true } } },
      });
      const now = new Date();
      if (!schedule?.enabled || !schedule.nextRunAt || schedule.nextRunAt > now)
        return;
      const planned = schedule.nextRunAt;
      const occurrence =
        schedule.cadence === 'ONCE'
          ? planned.toISOString()
          : localOccurrence(planned, schedule.timezone);
      let next = nextOccurrence(schedule as ScheduleInput, now);
      // A repeated wall-clock minute during the autumn DST change runs only once.
      while (
        next &&
        schedule.cadence !== 'ONCE' &&
        localOccurrence(next, schedule.timezone) === occurrence
      )
        next = nextOccurrence(schedule as ScheduleInput, next);
      let error: string | null = null;
      const actorId = await scheduleActor(tx, schedule, false);
      try {
        await scheduleActor(tx, schedule);
      } catch {
        error = 'SCHEDULE_ACCESS_REVOKED';
      }
      if (
        schedule.service.userId !== schedule.ownerId ||
        !schedule.owner.isActive
      )
        error = 'SCHEDULE_OWNER_CHANGED';
      else if (!error && now.getTime() - planned.getTime() > 120000)
        error = 'SCHEDULE_MISSED';
      else if (
        !error &&
        (schedule.service.installStatus !== 'INSTALLED' ||
          !schedule.service.nodeId)
      )
        error = 'SERVICE_NOT_INSTALLED';
      else if (
        !error &&
        ((await tx.serviceScheduleRun.count({
          where: { serviceId, status: 'RUNNING' },
        })) ||
          (await tx.job.count({
            where: { serviceId, status: { in: [...active] } },
          })) ||
          (await tx.serviceWorkspaceOperation.count({
            where: {
              serviceId,
              operation: {
                notIn: [
                  'runtime.status',
                  'files.list',
                  'files.read',
                  'backup.list',
                  'backup.read',
                ],
              },
              status: { in: ['PREPARED', 'SENT', 'EXECUTING'] },
            },
          })))
      )
        error = 'SCHEDULE_OPERATION_ACTIVE';
      const duplicate = await tx.serviceScheduleRun.findUnique({
        where: { scheduleId_occurrence: { scheduleId: id, occurrence } },
      });
      if (!duplicate) {
        const created = await tx.serviceScheduleRun.create({
          data: {
            scheduleId: id,
            serviceId,
            ownerId: schedule.ownerId,
            nodeId: schedule.service.nodeId,
            occurrence,
            scheduledAt: planned,
            action: schedule.action,
            stopForBackup: schedule.stopForBackup,
            resumeAfterBackup: schedule.resumeAfterBackup,
            status: error ? 'SKIPPED' : 'RUNNING',
            workerId: this.id,
            expiresAt: new Date(now.getTime() + 600000),
            errorCode: error,
            finishedAt: error ? now : null,
          },
        });
        await saveRunAuthor(tx, created.id, actorId);
      }
      await tx.serviceSchedule.update({
        where: { id },
        data: {
          nextRunAt: next,
          enabled: error === 'SCHEDULE_OWNER_CHANGED' ? false : !!next,
          version: { increment: 1 },
        },
      });
    });
  }
  private async expire(run: ServiceScheduleRun, force = false) {
    const changed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${run.serviceId} FOR UPDATE`;
      const updated = await tx.serviceScheduleRun.updateMany({
        where: {
          id: run.id,
          status: 'RUNNING',
          ...(force ? {} : { expiresAt: { lte: new Date() } }),
        },
        data: {
          status: 'UNKNOWN',
          errorCode: 'SCHEDULE_INTERRUPTED',
          finishedAt: new Date(),
        },
      });
      if (!updated.count) return false;
      if (run.jobId) {
        await tx.agentCommand.updateMany({
          where: { jobId: run.jobId, status: 'PREPARED' },
          data: {
            status: 'FAILED',
            errorCode: 'SCHEDULE_EXPIRED',
            finishedAt: new Date(),
          },
        });
        await tx.job.updateMany({
          where: {
            id: run.jobId,
            status: { in: ['PENDING', 'QUEUED'] },
            agentCommands: {
              none: { status: { in: ['SENT', 'ACCEPTED', 'UNKNOWN'] } },
            },
          },
          data: {
            status: 'CANCELLED',
            finishedAt: new Date(),
            errorMessage: 'SCHEDULE_EXPIRED',
          },
        });
      }
      return true;
    });
    if (changed) await this.notify(run, 'UNKNOWN', 'SCHEDULE_EXPIRED');
  }
  private async finish(
    run: ServiceScheduleRun,
    status: 'COMPLETED' | 'FAILED' | 'SKIPPED' | 'UNKNOWN',
    errorCode?: string,
  ) {
    const changed = await this.prisma.serviceScheduleRun.updateMany({
      where: { id: run.id, status: 'RUNNING', workerId: this.id },
      data: {
        status,
        errorCode: errorCode ?? run.errorCode,
        finishedAt: new Date(),
      },
    });
    if (changed.count)
      await this.notify(run, status, errorCode ?? run.errorCode);
  }
  private async notify(
    run: ServiceScheduleRun,
    status: string,
    errorCode: string | null = run.errorCode,
  ) {
    try {
      const service = await this.prisma.service.findFirst({
        where: { id: run.serviceId, userId: run.ownerId },
        select: {
          id: true,
          name: true,
          schedules: { where: { id: run.scheduleId }, select: { name: true } },
        },
      });
      if (!service) return;
      const item = await this.notifications.create(
        run.ownerId,
        scheduleNotification(
          run,
          status,
          service.name ?? run.serviceId,
          service.schedules?.[0]?.name ?? run.scheduleId,
          errorCode,
        ),
      );
      await this.gateway.sendToUser(run.ownerId, item);
    } catch {
      this.logger.warn('Schedule notification could not be delivered.');
    }
  }
  private async lifecycle(
    run: ServiceScheduleRun,
    action: 'START' | 'STOP' | 'RESTART',
    nextPhase: string,
  ) {
    if (this.stopped) return;
    await this.jobs.createScheduledLifecycle(
      await scheduleRunActor(this.prisma, run),
      run.serviceId,
      action,
      { id: run.id, workerId: this.id, expectedPhase: run.phase, nextPhase },
    );
  }
  private async advance(run: ServiceScheduleRun) {
    try {
      if (Date.now() - run.createdAt.getTime() > 1800000) {
        await this.expire(run, true);
        return;
      }
      const service = await this.prisma.service.findFirst({
        where: {
          id: run.serviceId,
          userId: run.ownerId,
          nodeId: run.nodeId,
          installStatus: 'INSTALLED',
          user: { isActive: true },
        },
        select: { id: true },
      });
      if (!service) {
        await this.expire(run, true);
        return;
      }
      const actorId = await scheduleRunActor(this.prisma, run);
      await this.prisma.serviceScheduleRun.updateMany({
        where: { id: run.id, status: 'RUNNING', workerId: this.id },
        data: { expiresAt: new Date(Date.now() + 600000) },
      });
      if (run.phase === 'CLAIMED') {
        const status = await this.workspace.status(actorId, run.serviceId);
        if (run.action !== 'BACKUP' && !run.action.startsWith('RUST_WIPE_')) {
          await this.lifecycle(
            run,
            run.action === 'STOP' ? 'STOP' : 'RESTART',
            'WAIT_ACTION',
          );
          return;
        }
        if (status.running !== true && status.running !== false)
          throw new Error('WORKSPACE_OPERATION_FAILED');
        const archives = await this.workspace.execute(
          actorId,
          run.serviceId,
          'backup.list',
        );
        if (
          !Array.isArray(archives.backups) ||
          typeof archives.limit !== 'number'
        )
          throw new Error('WORKSPACE_OPERATION_FAILED');
        if (archives.backups.length >= archives.limit) {
          await this.finish(run, 'FAILED', 'BACKUP_LIMIT_REACHED');
          return;
        }
        if (status.running && !run.stopForBackup) {
          await this.finish(run, 'SKIPPED', 'STOP_SERVICE_FOR_BACKUP');
          return;
        }
        if (status.running) {
          await this.prisma.serviceScheduleRun.update({
            where: { id: run.id },
            data: { wasRunning: true },
          });
          await this.lifecycle(run, 'STOP', 'WAIT_STOP');
          return;
        }
        await this.backup(run);
        return;
      }
      if (['WAIT_ACTION', 'WAIT_STOP', 'WAIT_START'].includes(run.phase)) {
        const job = run.jobId
          ? await this.prisma.job.findUnique({
              where: { id: run.jobId },
              select: { status: true },
            })
          : null;
        if (!job) {
          await this.finish(run, 'UNKNOWN', 'SCHEDULE_INTERRUPTED');
          return;
        }
        if (active.includes(job.status as (typeof active)[number])) return;
        if (job.status !== 'COMPLETED') {
          await this.finish(
            run,
            'FAILED',
            run.phase === 'WAIT_START'
              ? 'SCHEDULE_RESUME_FAILED'
              : 'SCHEDULE_POWER_FAILED',
          );
          return;
        }
        if (run.phase === 'WAIT_STOP') {
          await this.backup(run);
          return;
        }
        await this.finish(run, run.errorCode ? 'FAILED' : 'COMPLETED');
        return;
      }
      if (run.phase === 'BACKUP_DONE') {
        if (run.wasRunning && run.resumeAfterBackup) {
          await this.workspace.status(actorId, run.serviceId);
          await this.lifecycle(run, 'START', 'WAIT_START');
        } else await this.finish(run, run.errorCode ? 'FAILED' : 'COMPLETED');
      }
      // BACKUP_EXECUTING is deliberately not replayed after any interruption.
    } catch (error) {
      const code =
        error instanceof Error && /^[A-Z_]{1,64}$/.test(error.message)
          ? error.message
          : 'SCHEDULE_EXECUTION_FAILED';
      await this.finish(
        run,
        /UNKNOWN|TIMEOUT/.test(code) ? 'UNKNOWN' : 'FAILED',
        code,
      );
    }
  }
  private async backup(run: ServiceScheduleRun) {
    if (this.stopped) return;
    const claimed = await this.prisma.serviceScheduleRun.updateMany({
      where: {
        id: run.id,
        status: 'RUNNING',
        phase: run.phase,
        workerId: this.id,
      },
      data: {
        phase: 'BACKUP_EXECUTING',
        expiresAt: new Date(Date.now() + 1200000),
      },
    });
    if (!claimed.count) return;
    try {
      const result = await this.workspace.execute(
        await scheduleRunActor(this.prisma, run),
        run.serviceId,
        run.action.startsWith('RUST_WIPE_') ? 'rust.wipe' : 'backup.create',
        run.action.startsWith('RUST_WIPE_')
          ? {
              path:
                run.action === 'RUST_WIPE_ALL' ? 'map-and-blueprints' : 'map',
              force: true,
            }
          : {},
        false,
        run.id,
      );
      const backup = result.backup as { id?: string } | undefined;
      if (
        run.action.startsWith('RUST_WIPE_') &&
        (result.verified !== true || typeof backup?.id !== 'string')
      )
        throw new Error('RUST_WIPE_OUTCOME_UNKNOWN');
      await this.prisma.serviceScheduleRun.update({
        where: { id: run.id },
        data: {
          phase: 'BACKUP_DONE',
          backupId: typeof backup?.id === 'string' ? backup.id : null,
        },
      });
    } catch (error) {
      const code =
        error instanceof Error && /^[A-Z_]{1,64}$/.test(error.message)
          ? error.message
          : 'WORKSPACE_OPERATION_FAILED';
      if (/UNKNOWN|TIMEOUT/.test(code)) {
        await this.finish(run, 'UNKNOWN', code);
        return;
      }
      // Failed or uncertain destructive runs must never automatically restart a partially changed world.
      if (run.action.startsWith('RUST_WIPE_')) {
        await this.finish(run, 'FAILED', code);
        return;
      }
      // A definitive backup failure may still safely resume a service stopped by this run.
      await this.prisma.serviceScheduleRun.update({
        where: { id: run.id },
        data: { phase: 'BACKUP_DONE', errorCode: code },
      });
    }
  }
}
