import { X509Certificate } from 'node:crypto';
import { readFile, statfs } from 'node:fs/promises';
import type { AlertSettings, BackupSettings } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { SystemTaskRepository } from '../operations/system-task.repository';
import type { PanelBackupStore } from '../backups/panel-backup.store';
import { recordAlertObservation } from './system-alert-incidents';

export async function collectInfrastructureAlerts(
  prisma: PrismaService,
  tasks: SystemTaskRepository,
  config: AlertSettings,
  backups: PanelBackupStore,
  backupConfig: BackupSettings,
) {
  if (!config.enabled) return;
  const day = new Date().toISOString().slice(0, 10);
  const enqueue = (
    event: string,
    resourceId: string,
    resourceName: string,
    key = day,
  ) =>
    tasks.enqueue(
      'SYSTEM_ALERT',
      {
        event,
        eventId: key === day ? resourceId : key,
        resourceId,
        resourceName,
        sourceKey: `${event}:${resourceId}`,
        severity: 'error',
      },
      { dedupeKey: `${event}:${resourceId}:${key}` },
    );
  const disk = await statfs(process.cwd(), { bigint: true }).catch(() => null);
  if (disk && disk.blocks > 0n)
    await recordAlertObservation(
      prisma,
      {
        event: 'diskLow',
        resourceId: 'panel',
        resourceName: 'Panel',
        unhealthy:
          Number((disk.bavail * 10000n) / disk.blocks) / 100 <
          config.minFreeDiskPercent,
      },
      config,
    );
  if (process.env.AGENT_TLS_CERT_FILE) {
    const pem = await readFile(process.env.AGENT_TLS_CERT_FILE).catch(
      () => null,
    );
    let expires: number | null = null;
    try {
      if (pem && pem.length <= 524288)
        expires = Date.parse(new X509Certificate(pem).validTo);
    } catch {
      /* Invalid certificates need the same administrator attention as expiry. */
    }
    // Missing/unreadable data cannot prove recovery. A present but invalid certificate is unhealthy.
    if (pem)
      await recordAlertObservation(
        prisma,
        {
          event: 'certificateExpiring',
          resourceId: 'agent-tls',
          resourceName: 'Agent TLS',
          unhealthy:
            expires === null ||
            expires - Date.now() <= config.certificateWarningDays * 86400000,
        },
        config,
      );
  }
  if (backupConfig.storageLimitMb !== null) {
    const usage = await backups.usage().catch(() => null);
    if (usage !== null && Number.isFinite(usage) && usage >= 0)
      await recordAlertObservation(
        prisma,
        {
          event: 'backupStorageLow',
          resourceId: 'panel-backups',
          resourceName: 'Panel',
          unhealthy:
            (usage / (backupConfig.storageLimitMb * 1048576)) * 100 >=
            config.backupStorageWarningPercent,
        },
        config,
      );
  }
  if (config.smtpFailures) {
    const failures = await prisma.systemTask.findMany({
      where: {
        kind: {
          in: [
            'MAIL_TEST',
            'EMAIL_VERIFY',
            'ACCOUNT_RECOVERY',
            'NOTIFICATION_EMAIL',
          ],
        },
        status: 'FAILED',
        errorCode: 'SMTP_DELIVERY_FAILED',
        finishedAt: { gte: new Date(Date.now() - 86400000) },
      },
      select: { id: true },
      orderBy: { finishedAt: 'desc' },
      take: 30,
    });
    for (const failure of failures)
      await enqueue('smtpFailed', failure.id, 'SMTP', failure.id);
  }
}
