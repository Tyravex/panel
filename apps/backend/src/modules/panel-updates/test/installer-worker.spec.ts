import { DEFAULT_CONFIGURATION } from '@shared/types';
import { PanelInstallationWorker } from '../execution/installation.worker';
import { randomUUID } from 'node:crypto';

jest.mock('../execution/update-preflight', () => ({
  updateSnapshot: jest.fn().mockResolvedValue({ compatibilityReady: true }),
  assertUpdateIdle: jest.fn().mockResolvedValue(undefined),
}));
describe('Installer dispatch and recovery', () => {
  function fixture() {
    const row = {
      id: randomUUID(),
      kind: 'PANEL_UPDATE',
      status: 'UPDATE_PENDING',
      payload: {
        operation: 'INSTALL',
        version: '1.0.1',
        planId: randomUUID(),
        planHash: 'a'.repeat(64),
      },
      actorId: 1,
      actorName: 'operator',
    };
    const events: string[] = [];
    const task = {
      findFirst: jest.fn().mockResolvedValue(row),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn().mockResolvedValue({}),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({}),
    };
    const tx = {
      systemTask: task,
      $queryRaw: jest.fn(),
      adminAuditLog: { create: jest.fn() },
    };
    const db = {
      ...tx,
      $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) =>
        work(tx),
      ),
    };
    const host = {
      configured: () => true,
      status: () => ({ available: true }),
      state: jest.fn().mockReturnValue(null),
      send: jest.fn(() => events.push('send')),
    };
    const configuration = {
      read: jest.fn((section: string) =>
        Promise.resolve({
          value:
            section === 'updates'
              ? DEFAULT_CONFIGURATION.updates
              : DEFAULT_CONFIGURATION.backups,
        }),
      ),
    };
    const backups = {
      readiness: jest.fn().mockResolvedValue({ ready: true }),
      create: jest.fn((id: string) => {
        events.push('backup');
        return Promise.resolve({ id, sha256: 'a'.repeat(64) });
      }),
      verify: jest.fn(() => {
        events.push('verify');
        return Promise.resolve();
      }),
    };
    const lock = { clear: jest.fn() },
      operations = {
        plan: jest
          .fn()
          .mockResolvedValue({
            previousVersion: '1.0.0',
            pendingMigrations: [],
          }),
        enqueue: jest.fn(),
      };
    const worker = new PanelInstallationWorker(
      db as never,
      host as never,
      configuration as never,
      backups as never,
      lock as never,
      operations as never,
      {} as never,
    );
    return { worker, row, task, host, backups, events };
  }
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  async function dispatched(f: ReturnType<typeof fixture>) {
    await f.worker.tick();
    await jest.advanceTimersByTimeAsync(1300);
    await f.worker.onModuleDestroy();
  }
  it('creates and verifies the backup before sending any installation request', async () => {
    const f = fixture();
    await dispatched(f);
    expect(f.events).toEqual(['backup', 'verify', 'send']);
    expect(f.host.send).toHaveBeenCalledWith(
      f.row.id,
      'INSTALL',
      '1.0.1',
      expect.objectContaining({
        backup: expect.objectContaining({ verified: true }) as unknown,
      }),
    );
  });
  it('never sends when backup verification fails and releases the update lock', async () => {
    const f = fixture();
    f.backups.verify.mockRejectedValueOnce(
      Error('UPDATE_BACKUP_FAILED') as never,
    );
    await dispatched(f);
    expect(f.host.send).not.toHaveBeenCalled();
    expect(f.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'UPDATE_FAILED' }) as unknown,
      }),
    );
  });
  it('marks an expired dispatched receipt unknown without retrying the command', async () => {
    const f = fixture();
    f.task.findFirst.mockResolvedValue({
      ...f.row,
      status: 'UPDATE_RUNNING',
      leaseUntil: new Date(Date.now() - 1),
    });
    await f.worker.tick();
    await f.worker.tick();
    await f.worker.onModuleDestroy();
    expect(f.host.send).not.toHaveBeenCalled();
    expect(f.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: 'UPDATE_UNKNOWN', errorCode: 'UPDATE_OUTCOME_UNKNOWN' },
      }),
    );
  });
  it('persists new host events even when the phase is unchanged', async () => {
    const f = fixture();
    f.task.findFirst.mockResolvedValue({
      ...f.row,
      status: 'UPDATE_RUNNING',
      result: { phase: 'PREPARING', hostRevision: 1 },
    } as never);
    f.host.state.mockReturnValue({
      version: '1.0.1',
      operation: 'INSTALL',
      phase: 'PREPARING',
      progress: 42,
      revision: 2,
      updatedAt: Date.now(),
      completedStages: ['download', 'verify', 'backup'],
      events: [{ phase: 'PREPARING', at: Date.now(), level: 'info' }],
    } as never);
    await f.worker.tick();
    await f.worker.onModuleDestroy();
    expect(f.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          result: expect.objectContaining({
            hostRevision: 2,
            completedStages: ['download', 'verify', 'backup'],
          }),
        }),
      }),
    );
    expect(f.host.send).not.toHaveBeenCalled();
  });
  it('does not finalize success without exact health confirmation', async () => {
    const f = fixture();
    f.task.findFirst.mockResolvedValue({ ...f.row, status: 'UPDATE_RUNNING' });
    f.host.state.mockReturnValue({
      version: '1.0.1',
      operation: 'INSTALL',
      phase: 'SUCCEEDED',
      progress: 100,
      result: { version: 'wrong', commit: 'a'.repeat(40) },
    } as never);
    await f.worker.tick();
    await f.worker.onModuleDestroy();
    expect(f.task.updateMany).not.toHaveBeenCalled();
  });
});
