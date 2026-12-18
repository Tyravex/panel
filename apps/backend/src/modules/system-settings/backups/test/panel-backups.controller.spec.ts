import type { PrismaService } from '@/prisma/prisma.service';
import type { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import type { ConfigurationRepository } from '../../configuration/configuration.repository';
import type { SystemTaskRepository } from '../../operations/system-task.repository';
import { systemOperationSummarySelect } from '../../operations/system-operation-summary';
import type { PanelBackupStore } from '../panel-backup.store';
import { PanelBackupsController } from '../panel-backups.controller';

describe('Backup readiness history output', () => {
  const prisma = { systemTask: { findMany: jest.fn() }, $queryRaw: jest.fn() };
  const store = { readiness: jest.fn(), usage: jest.fn() };
  const configuration = { read: jest.fn() };
  const controller = new PanelBackupsController(
    prisma as unknown as PrismaService,
    store as unknown as PanelBackupStore,
    {} as SystemTaskRepository,
    {} as SensitiveActionsService,
    configuration as unknown as ConfigurationRepository,
  );
  const row = () => ({
    id: 'backup-fixture',
    kind: 'PANEL_BACKUP',
    status: 'SUCCEEDED',
    payload: { source: 'automatic', credential: 'fixture-secret' },
    dedupeKey: null,
    result: {
      bytes: 42,
      sha256: 'a'.repeat(64),
      verified: true,
      fileName: 'private-file.tvxbackup',
      path: '/private/panel',
      password: 'fixture-secret',
    },
    errorCode: 'provider error with fixture-secret',
    createdAt: new Date('2026-12-17T10:00:00Z'),
    finishedAt: new Date('2026-12-17T10:01:00Z'),
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$queryRaw.mockResolvedValue([
      { source: 'automatic', count: 2n },
      { source: 'manual', count: 1n },
    ]);
    configuration.read.mockResolvedValue({
      value: {
        storageLimitMb: 10,
        manualRetentionCount: 5,
        retentionCount: 10,
      },
    });
    store.readiness.mockResolvedValue({
      keyReady: true,
      toolSource: 'pg_dump',
      ready: true,
      maxBytes: 1024,
    });
    store.usage.mockResolvedValue(128);
    prisma.systemTask.findMany.mockResolvedValue([row()]);
  });
  it('uses the common safelist and never returns historical provider errors, paths or private payloads', async () => {
    const output = await controller.list();
    expect(output.items).toEqual([
      {
        id: 'backup-fixture',
        kind: 'PANEL_BACKUP',
        status: 'SUCCEEDED',
        source: 'automatic',
        result: { bytes: 42, sha256: 'a'.repeat(64), verified: true },
        errorCode: 'SYSTEM_TASK_FAILED',
        createdAt: '2026-12-17T10:00:00.000Z',
        finishedAt: '2026-12-17T10:01:00.000Z',
      },
    ]);
    const serialized = JSON.stringify(output);
    for (const secret of [
      'fixture-secret',
      'private-file',
      '/private/panel',
      'dedupeKey',
      'payload',
    ])
      expect(serialized).not.toContain(secret);
    expect(prisma.systemTask.findMany).toHaveBeenCalledWith({
      where: { kind: { in: ['PANEL_BACKUP', 'BACKUP_VERIFY'] } },
      select: { ...systemOperationSummarySelect, payload: true },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  });
  it('preserves backup storage counts and historical automatic/manual classification', async () => {
    prisma.systemTask.findMany.mockResolvedValue([
      row(),
      {
        ...row(),
        id: 'scheduled',
        payload: null,
        dedupeKey: 'panel-backup:scheduled',
      },
      {
        ...row(),
        id: 'manual',
        payload: {},
        dedupeKey: null,
        errorCode: 'BACKUP_CHECKSUM_FAILED',
      },
      {
        ...row(),
        id: 'verification',
        kind: 'BACKUP_VERIFY',
        result: { verified: true, deleted: false },
        errorCode: null,
      },
    ]);
    const output = await controller.list();
    expect(output.storage).toEqual({
      usedBytes: 128,
      limitBytes: 10 * 1048576,
      manualCount: 1,
      automaticCount: 2,
      manualLimit: 5,
      automaticLimit: 10,
    });
    expect(output.items.map((item) => item.source)).toEqual([
      'automatic',
      'automatic',
      'manual',
      undefined,
    ]);
    expect(output.items[2].errorCode).toBe('BACKUP_CHECKSUM_FAILED');
    expect(output.items[3].result).toEqual({ verified: true, deleted: false });
  });
  it('normalizes malformed result values instead of spreading them into the response', async () => {
    prisma.systemTask.findMany.mockResolvedValue([
      {
        ...row(),
        result: {
          bytes: -5,
          sha256: 'invalid',
          verified: 'true',
          deleted: 'false',
        },
        status: 'OLD_INTERNAL_STATE',
        errorCode: null,
      },
    ]);
    expect((await controller.list()).items[0]).toMatchObject({
      result: null,
      status: 'FAILED',
      errorCode: null,
    });
  });
});
