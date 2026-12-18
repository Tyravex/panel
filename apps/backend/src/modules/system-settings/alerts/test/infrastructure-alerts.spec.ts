import { readFile, statfs } from 'node:fs/promises';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { SystemTaskRepository } from '../../operations/system-task.repository';
import type { PanelBackupStore } from '../../backups/panel-backup.store';
import { collectInfrastructureAlerts } from '../infrastructure-alerts';
import { recordAlertObservation } from '../system-alert-incidents';
jest.mock('../system-alert-incidents', () => ({
  recordAlertObservation: jest.fn(),
}));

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
      { ...DEFAULT_CONFIGURATION.alerts, enabled: true },
      { usage } as unknown as PanelBackupStore,
      backups,
    );
  it('stays quiet when thresholds are healthy and no backup quota is configured', async () => {
    await collect();
    expect(enqueue).not.toHaveBeenCalled();
    expect(usage).not.toHaveBeenCalled();
    expect(recordAlertObservation).toHaveBeenCalledWith(
      expect.anything(),
      {
        event: 'diskLow',
        resourceId: 'panel',
        resourceName: 'Panel',
        unhealthy: false,
      },
      expect.anything(),
    );
  });
  it('reports low disk, invalid certificates, nearly full backup storage and SMTP failures with distinct dedupe keys', async () => {
    jest
      .mocked(statfs)
      .mockResolvedValue({ blocks: 100n, bavail: 5n } as never);
    process.env.AGENT_TLS_CERT_FILE = '/test-certificate.pem';
    jest.mocked(readFile).mockResolvedValue(Buffer.from('invalid certificate'));
    usage.mockResolvedValue(950 * 1048576);
    findMany.mockResolvedValue([{ id: 'failed-mail' }]);
    await collect({ ...DEFAULT_CONFIGURATION.backups, storageLimitMb: 1024 });
    expect(
      jest
        .mocked(recordAlertObservation)
        .mock.calls.map((call) => call[1].event),
    ).toEqual(['diskLow', 'certificateExpiring', 'backupStorageLow']);
    expect(
      jest
        .mocked(recordAlertObservation)
        .mock.calls.every((call) => call[1].unhealthy),
    ).toBe(true);
    expect(enqueue.mock.calls.map((call) => call[1].event)).toEqual([
      'smtpFailed',
    ]);
    const keys = enqueue.mock.calls.map((call) => call[2]?.dedupeKey);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe('smtpFailed:failed-mail:failed-mail');
    expect(enqueue.mock.calls[0][1].severity).toBe('error');
  });
  it('does not report a zero disk reading when platform metrics are unavailable', async () => {
    jest.mocked(statfs).mockRejectedValue(new Error('unsupported'));
    await collect();
    expect(enqueue).not.toHaveBeenCalled();
    expect(recordAlertObservation).not.toHaveBeenCalled();
  });
  it('does not infer recovery after missing certificate data or failed backup measurement', async () => {
    process.env.AGENT_TLS_CERT_FILE = '/test-certificate.pem';
    jest.mocked(readFile).mockRejectedValue(new Error('Unavailable'));
    usage.mockRejectedValue(new Error('Unavailable'));
    await collect({ ...DEFAULT_CONFIGURATION.backups, storageLimitMb: 1024 });
    expect(
      jest
        .mocked(recordAlertObservation)
        .mock.calls.map((call) => call[1].event),
    ).toEqual(['diskLow']);
  });
});
