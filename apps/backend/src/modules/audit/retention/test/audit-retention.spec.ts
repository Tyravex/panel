import { AuditRetentionService } from '../audit-retention.service';
import { AuditRetentionWorker } from '../audit-retention.worker';

function setup(retentionDays: number | null = null) {
  const db = {
    auditSettings: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          retentionDays
            ? { retentionDays, updatedAt: new Date('2026-11-01T00:00:00Z') }
            : null,
        ),
      upsert: jest.fn(),
    },
    adminAuditLog: {
      findMany: jest.fn().mockResolvedValue([{ id: 'old-1' }]),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation(
    (operation: (tx: typeof db) => Promise<unknown>) => operation(db),
  );
  return { db, service: new AuditRetentionService(db as never) };
}
describe('Audit retention policy', () => {
  it('never deletes history with the default, disabled policy', async () => {
    const { db, service } = setup();
    expect(await service.expireBatch()).toBe(0);
    expect(db.adminAuditLog.findMany).not.toHaveBeenCalled();
    expect(db.adminAuditLog.deleteMany).not.toHaveBeenCalled();
  });
  it('deletes only a bounded batch older than the configured period under the shared lock', async () => {
    const { db, service } = setup(30);
    expect(await service.expireBatch(new Date('2026-11-26T12:00:00Z'))).toBe(1);
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.adminAuditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 1000,
        where: { createdAt: { lt: new Date('2026-10-27T12:00:00Z') } },
      }),
    );
    expect(db.adminAuditLog.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['old-1'] },
        createdAt: { lt: new Date('2026-10-27T12:00:00Z') },
      },
    });
  });
  it('rejects stale policy writes before changing or auditing anything', async () => {
    const { db, service } = setup(90);
    await expect(
      service.save({ retentionDays: 30, expectedUpdatedAt: null }, 7),
    ).rejects.toThrow('AUDIT_SETTINGS_CONFLICT');
    expect(db.auditSettings.upsert).not.toHaveBeenCalled();
    expect(db.adminAuditLog.create).not.toHaveBeenCalled();
  });
  it.each([0, -1, 1, 400, '30', undefined])(
    'rejects unsupported retention %j',
    async (value) => {
      const { service } = setup();
      await expect(
        service.save({ retentionDays: value, expectedUpdatedAt: null }, 7),
      ).rejects.toThrow('INVALID_AUDIT_RETENTION');
    },
  );
  it('does not overlap expiry runs and waits for the active run on shutdown', async () => {
    let finish!: () => void;
    const expireBatch = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const worker = new AuditRetentionWorker({ expireBatch } as never);
    const first = worker.tick();
    void worker.tick();
    expect(expireBatch).toHaveBeenCalledTimes(1);
    const shutdown = worker.onModuleDestroy();
    finish();
    await Promise.all([first, shutdown]);
  });
});
