import { readFile, statfs } from 'node:fs/promises';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { SystemTaskRepository } from '../../operations/system-task.repository';
import type { PanelBackupStore } from '../../backups/panel-backup.store';
import { collectInfrastructureAlerts } from '../infrastructure-alerts';

jest.mock('node:fs/promises', () => ({
  statfs: jest.fn(),
  readFile: jest.fn(),
}));
describe('Infrastructure alert thresholds', () => {
  const originalCertificate = process.env.AGENT_TLS_CERT_FILE;
  const enqueue = jest.fn<
      ReturnType<SystemTaskRepository['enqueue']>,
      Parameters<SystemTaskRepository['enqueue']>
    >(),
    findMany = jest.fn(),
    usage = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.AGENT_TLS_CERT_FILE;
    jest
      .mocked(statfs)
      .mockResolvedValue({ blocks: 100n, bavail: 80n } as never);
    findMany.mockResolvedValue([]);
    usage.mockResolvedValue(0);
    enqueue.mockResolvedValue({ id: 'test', status: 'PENDING' });
  });
  afterAll(() => {
    if (originalCertificate === undefined)
      delete process.env.AGENT_TLS_CERT_FILE;
    else process.env.AGENT_TLS_CERT_FILE = originalCertificate;
  });
  const collect = (backups = DEFAULT_CONFIGURATION.backups) =>
    collectInfrastructureAlerts(
      { systemTask: { findMany } } as unknown as PrismaService,
      { enqueue } as unknown as SystemTaskRepository,
      DEFAULT_CONFIGURATION.alerts,
      { usage } as unknown as PanelBackupStore,
      backups,
    );
  it('stays quiet when thresholds are healthy and no backup quota is configured', async () => {
    await collect();
    expect(enqueue).not.toHaveBeenCalled();
    expect(usage).not.toHaveBeenCalled();
  });
  it('reports low disk, invalid certificates, nearly full backup storage and SMTP failures with distinct dedupe keys', async () => {
    jest
      .mocked(statfs)
      .mockResolvedValue({ blocks: 100n, bavail: 5n } as never);
    process.env.AGENT_TLS_CERT_FILE = '/test-certificate.pem';
    jest
      .mocked(readFile)
      .mockResolvedValue(Buffer.from('invalid certificate') as never);
    usage.mockResolvedValue(950 * 1048576);
    findMany.mockResolvedValue([{ id: 'failed-mail' }]);
    await collect({ ...DEFAULT_CONFIGURATION.backups, storageLimitMb: 1024 });
    expect(enqueue.mock.calls.map((call) => call[1].event)).toEqual([
      'diskLow',
      'certificateExpiring',
      'backupStorageLow',
      'smtpFailed',
    ]);
    const keys = enqueue.mock.calls.map((call) => call[2]?.dedupeKey);
    expect(new Set(keys).size).toBe(4);
    expect(keys[3]).toBe('smtpFailed:failed-mail:failed-mail');
  });
  it('does not report a zero disk reading when platform metrics are unavailable', async () => {
    jest.mocked(statfs).mockRejectedValue(new Error('unsupported'));
    await collect();
    expect(enqueue).not.toHaveBeenCalled();
  });
});
