import {
  Injectable,
  Logger,
  Optional,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Prisma, type SystemTask } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { AccountRecoveryService } from '@/modules/auth/security/account-recovery.service';
import { decryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { NotificationEmailService } from '@/modules/notifications/delivery/notification-email.service';
import { ConfigurationRepository } from '../configuration/configuration.repository';
import { PanelMailService } from '../mail/panel-mail.service';
import { PanelBackupStore } from '../backups/panel-backup.store';
import { SystemTaskRepository } from './system-task.repository';
import {
  applyBackupRetention,
  backupSource,
} from '../backups/backup-retention';
import { collectInfrastructureAlerts } from '../alerts/infrastructure-alerts';
import { cleanOperationHistory } from './operation-history';
import { safeSystemTaskError } from './system-task-errors';
import { deliverSystemAlertTest } from '../alerts/system-alert-test';
import { collectNodeAlerts } from '../alerts/system-alert-incidents';
import { deliverAdministrativeAlert } from '../alerts/system-alert-delivery';
import { collectAlertEscalations } from '../alerts/incidents/alert-escalation-collector';
import { cleanAlertHistory } from '../alerts/incidents/alert-retention';

@Injectable()
export class SystemTaskWorker implements OnModuleInit, OnModuleDestroy {
  private readonly id = randomUUID();
  private readonly logger = new Logger(SystemTaskWorker.name);
  private timer?: NodeJS.Timeout;
  private coordinating = false;
  private lastAlertScan = 0;
  private lastHistoryCleanup = 0;
  private coordination?: Promise<void>;
  private stopped = false;
  private readonly active = new Map<string, Promise<void>>();
  private readonly controller = new AbortController();
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: SystemTaskRepository,
    private readonly configuration: ConfigurationRepository,
    private readonly recovery: AccountRecoveryService,
    private readonly mail: PanelMailService,
    private readonly backups: PanelBackupStore,
    private readonly notifications: NotificationsService,
    private readonly gateway: NotificationsGateway,
    @Optional() private readonly notificationEmail?: NotificationEmailService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 5000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.controller.abort();
    await this.coordination;
    await Promise.allSettled([...this.active.values()]);
  }
  tick() {
    if (this.coordinating || this.stopped)
      return this.coordination ?? Promise.resolve();
    this.coordinating = true;
    this.coordination = this.coordinate().finally(() => {
      this.coordinating = false;
      this.coordination = undefined;
    });
    return this.coordination;
  }
  private async coordinate() {
    try {
      await this.prisma.systemTask.updateMany({
        where: { status: 'RUNNING', leaseUntil: { lt: new Date() } },
        data: {
          status: 'FAILED',
          errorCode: 'SYSTEM_TASK_INTERRUPTED',
          encryptedPayload: null,
          finishedAt: new Date(),
        },
      });
      await this.notificationEmail?.recoverExpired?.();
      for (const [lane, kinds] of [
        [
          'delivery',
          [
            'ACCOUNT_RECOVERY',
            'EMAIL_VERIFY',
            'MAIL_TEST',
            'SYSTEM_ALERT',
            'NOTIFICATION_EMAIL',
          ],
        ],
        ['backup', ['PANEL_BACKUP', 'BACKUP_VERIFY']],
      ] as const) {
        if (!this.active.has(lane)) {
          const task = await this.claim([...kinds]);
          if (task) {
            if (this.stopped) {
              await this.prisma.systemTask.updateMany({
                where: { id: task.id, workerId: this.id, status: 'RUNNING' },
                data: { status: 'PENDING', workerId: null, leaseUntil: null },
              });
              return;
            }
            const operation = this.execute(task).finally(() =>
              this.active.delete(lane),
            );
            this.active.set(lane, operation);
          }
        }
      }
      await this.scheduleBackup();
      await this.collectAlerts();
      if (Date.now() - this.lastHistoryCleanup >= 3600000) {
        this.lastHistoryCleanup = Date.now();
        await cleanOperationHistory(
          this.prisma,
          (await this.configuration.read('operations')).value
            .historyRetentionDays,
        );
        await cleanAlertHistory(
          this.prisma,
          (await this.configuration.read('alerts')).value.management?.retention,
        );
      }
    } catch {
      this.logger.warn(
        'System task coordination deferred. No credentials are logged.',
      );
    }
  }
  private claim(kinds: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT "id" FROM "SystemTask" WHERE "status"='PENDING' AND "scheduledAt"<=CURRENT_TIMESTAMP AND "kind" IN (${Prisma.join(kinds)}) ORDER BY "createdAt" FOR UPDATE SKIP LOCKED LIMIT 1`,
      );
      if (!rows[0]) return null;
      return tx.systemTask.update({
        where: { id: rows[0].id },
        data: {
          status: 'RUNNING',
          workerId: this.id,
          leaseUntil: new Date(Date.now() + 300000),
          startedAt: new Date(),
        },
      });
    });
  }
  private async execute(task: SystemTask) {
    const abort = new AbortController();
    const shutdown = () => abort.abort();
    this.controller.signal.addEventListener('abort', shutdown, { once: true });
    const heartbeat = setInterval(() => {
      void this.prisma.systemTask
        .updateMany({
          where: {
            id: task.id,
            workerId: this.id,
            status: 'RUNNING',
            leaseUntil: { gt: new Date() },
          },
          data: { leaseUntil: new Date(Date.now() + 300000) },
        })
        .then((result) => {
          if (result.count !== 1) abort.abort();
        })
        .catch(() => abort.abort());
    }, 30000);
    heartbeat.unref();
    try {
      let payload: Record<string, unknown> =
        task.payload &&
        typeof task.payload === 'object' &&
        !Array.isArray(task.payload)
          ? task.payload
          : {};
      if (task.encryptedPayload)
        payload = JSON.parse(
          decryptSecuritySecret(
            task.encryptedPayload,
            `system-task:${task.id}`,
          ),
        ) as Record<string, unknown>;
      let result: unknown;
      if (task.kind === 'ACCOUNT_RECOVERY' || task.kind === 'EMAIL_VERIFY')
        result = await this.recovery.deliver(task.kind, payload);
      else if (task.kind === 'NOTIFICATION_EMAIL') {
        if (!this.notificationEmail)
          throw new Error('NOTIFICATION_EMAIL_UNAVAILABLE');
        result = await this.notificationEmail.deliver(payload, abort.signal);
      } else if (task.kind === 'MAIL_TEST') {
        if (typeof payload.email !== 'string')
          throw new Error('INVALID_MAIL_TASK');
        await this.mail.sendText(
          payload.email,
          'Tyravex — SMTP test',
          'Tyravex SMTP delivery test.',
        );
        result = { delivered: true };
      } else if (task.kind === 'PANEL_BACKUP') {
        const config = (await this.configuration.read('backups')).value;
        result = {
          ...(await this.backups.create(
            task.id,
            config.includeAssets,
            abort.signal,
            config.storageLimitMb,
          )),
          source: backupSource(task),
        };
      } else if (task.kind === 'BACKUP_VERIFY') {
        const backup = await this.prisma.systemTask.findUnique({
          where: { id: String(payload.backupId) },
        });
        const data = backup?.result as {
          sha256?: unknown;
          deleted?: unknown;
        } | null;
        if (
          backup?.kind !== 'PANEL_BACKUP' ||
          backup.status !== 'SUCCEEDED' ||
          typeof data?.sha256 !== 'string' ||
          data.deleted
        )
          throw new Error('BACKUP_NOT_FOUND');
        result = await this.backups.verify(backup.id, data.sha256);
      } else if (task.kind === 'SYSTEM_ALERT')
        result = await this.deliverAlert(payload, task.actorId);
      else throw new Error('UNKNOWN_SYSTEM_TASK');
      if (abort.signal.aborted) throw new Error('SYSTEM_TASK_INTERRUPTED');
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.systemTask.updateMany({
          where: {
            id: task.id,
            workerId: this.id,
            status: 'RUNNING',
            leaseUntil: { gt: new Date() },
          },
          data: {
            status: 'SUCCEEDED',
            result: result as Prisma.InputJsonObject,
            encryptedPayload: null,
            finishedAt: new Date(),
            leaseUntil: null,
          },
        });
        if (changed.count !== 1) throw new Error('SYSTEM_TASK_LEASE_LOST');
        if (task.kind === 'PANEL_BACKUP' || task.kind === 'BACKUP_VERIFY')
          await tx.adminAuditLog.create({
            data: {
              actorId: task.actorId,
              action:
                task.kind === 'PANEL_BACKUP'
                  ? 'PANEL_BACKUP_CREATED'
                  : 'PANEL_BACKUP_VERIFIED',
              targetType: 'PANEL_SETTING',
              targetId: task.id,
            },
          });
      });
      if (task.kind === 'PANEL_BACKUP')
        await applyBackupRetention(
          this.prisma,
          this.backups,
          (await this.configuration.read('backups')).value,
          backupSource(task),
        );
    } catch (error) {
      const errorCode = this.stopped
        ? 'SYSTEM_TASK_INTERRUPTED'
        : safeSystemTaskError(
            error instanceof Error ? error.message : undefined,
          );
      await this.prisma.systemTask
        .updateMany({
          where: { id: task.id, workerId: this.id, status: 'RUNNING' },
          data: {
            status: 'FAILED',
            errorCode,
            encryptedPayload: null,
            finishedAt: new Date(),
            leaseUntil: null,
          },
        })
        .catch(() => undefined);
    } finally {
      clearInterval(heartbeat);
      this.controller.signal.removeEventListener('abort', shutdown);
    }
  }
  private async scheduleBackup() {
    const config = (await this.configuration.read('backups')).value;
    if (!config.enabled || new Date().getUTCHours() !== config.hourUtc) return;
    if (!(await this.backups.readiness()).ready) return;
    await this.tasks
      .enqueue(
        'PANEL_BACKUP',
        { source: 'automatic' },
        { dedupeKey: `panel-backup:${new Date().toISOString().slice(0, 10)}` },
      )
      .catch((error: unknown) => {
        if (
          !(error instanceof Error) ||
          error.message !== 'BACKUP_ALREADY_ACTIVE'
        )
          throw error;
      });
  }
  private async collectAlerts() {
    if (Date.now() - this.lastAlertScan < 60000) return;
    this.lastAlertScan = Date.now();
    const config = (await this.configuration.read('alerts')).value;
    if (!config.enabled) return;
    await collectInfrastructureAlerts(
      this.prisma,
      this.tasks,
      config,
      this.backups,
      (await this.configuration.read('backups')).value,
    );
    await collectNodeAlerts(this.prisma, config);
    await collectAlertEscalations(this.prisma, config);
    if (config.jobFailures) {
      const jobs = await this.prisma.job.findMany({
        where: {
          status: 'FAILED',
          finishedAt: { gte: new Date(Date.now() - 86400000) },
        },
        select: {
          id: true,
          serviceId: true,
          service: { select: { name: true } },
        },
        take: 30,
        orderBy: { finishedAt: 'desc' },
      });
      for (const job of jobs)
        await this.tasks.enqueue(
          'SYSTEM_ALERT',
          {
            event: 'jobFailed',
            eventId: job.id,
            resourceId: job.serviceId ?? job.id,
            resourceName: job.service?.name ?? job.id,
            severity: 'error',
            sourceKey: `jobFailed:${job.id}`,
          },
          { dedupeKey: `job-failed:${job.id}` },
        );
    }
    if (config.backupFailures) {
      const backups = await this.prisma.systemTask.findMany({
        where: {
          kind: 'PANEL_BACKUP',
          status: 'FAILED',
          createdAt: { gte: new Date(Date.now() - 86400000) },
        },
        select: { id: true },
        take: 30,
      });
      for (const backup of backups)
        await this.tasks.enqueue(
          'SYSTEM_ALERT',
          {
            event: 'backupFailed',
            eventId: backup.id,
            resourceId: backup.id,
            resourceName: backup.id,
            severity: 'error',
            sourceKey: `backupFailed:${backup.id}`,
          },
          { dedupeKey: `backup-failed:${backup.id}` },
        );
    }
  }
  private async deliverAlert(
    payload: Record<string, unknown>,
    actorId: number | null,
  ) {
    if (payload.test === true || payload.event === 'SYSTEM_ALERT_TEST') {
      if (payload.event !== 'SYSTEM_ALERT_TEST' || payload.test !== true)
        throw new Error('INVALID_SYSTEM_ALERT_TEST');
      return deliverSystemAlertTest(
        this.prisma,
        this.notifications,
        this.gateway,
        actorId,
        payload,
      );
    }
    return deliverAdministrativeAlert(
      {
        prisma: this.prisma,
        configuration: this.configuration,
        notifications: this.notifications,
        gateway: this.gateway,
      },
      payload,
    );
  }
}
