import { X509Certificate } from 'node:crypto';
import { readFile, statfs } from 'node:fs/promises';
import type { AlertSettings, BackupSettings } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { SystemTaskRepository } from '../operations/system-task.repository';
import type { PanelBackupStore } from '../backups/panel-backup.store';

export async function collectInfrastructureAlerts(
  prisma: PrismaService,
  tasks: SystemTaskRepository,
  config: AlertSettings,
  backups: PanelBackupStore,
  backupConfig: BackupSettings,
) {
  const day = new Date().toISOString().slice(0, 10);
  const enqueue = (
    event: string,
    resourceId: string,
    resourceName: string,
    key = day,
  ) =>
    tasks.enqueue(
      'SYSTEM_ALERT',
      { event, resourceId, resourceName },
      { dedupeKey: `${event}:${resourceId}:${key}` },
    );
  const disk = await statfs(process.cwd(), { bigint: true }).catch(() => null);
  if (
    disk &&
    disk.blocks > 0n &&
    Number((disk.bavail * 10000n) / disk.blocks) / 100 <
      config.minFreeDiskPercent
  )
    await enqueue('diskLow', 'panel', 'Panel');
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
    if (
      expires === null ||
      expires - Date.now() <= config.certificateWarningDays * 86400000
    )
      await enqueue('certificateExpiring', 'agent-tls', 'Agent TLS');
  }
  if (backupConfig.storageLimitMb !== null) {
    const usage = await backups.usage();
    if (
      (usage / (backupConfig.storageLimitMb * 1048576)) * 100 >=
      config.backupStorageWarningPercent
    )
      await enqueue('backupStorageLow', 'panel-backups', 'Panel');
  }
  if (config.smtpFailures) {
    const failures = await prisma.systemTask.findMany({
      where: {
        kind: { in: ['MAIL_TEST', 'EMAIL_VERIFY', 'ACCOUNT_RECOVERY'] },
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
