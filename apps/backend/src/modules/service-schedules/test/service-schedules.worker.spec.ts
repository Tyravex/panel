import { testMatch } from '@/common/test/matchers';
import { asyncFixture } from '@/common/test/async-fixture';
import { ServiceSchedulesWorker } from '../service-schedules.worker';

describe('Scheduled backup state machine', () => {
  const db = {
    $queryRaw: jest.fn().mockResolvedValue([{ ready: false }]),
    service: { findFirst: jest.fn() },
    serviceScheduleRun: { update: jest.fn(), updateMany: jest.fn() },
    job: { findUnique: jest.fn() },
  };
  const jobs = { createScheduledLifecycle: jest.fn() };
  const workspace = { status: jest.fn(), execute: jest.fn() };
  const notifications = {
    create: jest.fn<Promise<unknown>, [number, string]>(),
  };
  const gateway = { sendToUser: jest.fn() };
  let worker: ServiceSchedulesWorker;
  let advance: (run: any) => Promise<void>;
  const run = (patch: object = {}) => ({
    id: 'run-1',
    scheduleId: 'schedule-1',
    serviceId: 'service-1',
    ownerId: 7,
    nodeId: 'node-1',
    action: 'BACKUP',
    phase: 'CLAIMED',
    status: 'RUNNING',
    stopForBackup: false,
    resumeAfterBackup: false,
    wasRunning: false,
    errorCode: null,
    createdAt: new Date(),
    ...patch,
  });
  beforeEach(() => {
    jest.resetAllMocks();
    db.$queryRaw.mockResolvedValue([{ ready: false }]);
    db.service.findFirst.mockResolvedValue({
      id: 'service-1',
      name: 'Discord Test',
      schedules: [{ name: 'Nightly backup' }],
    });
    db.serviceScheduleRun.updateMany.mockResolvedValue({ count: 1 });
    db.serviceScheduleRun.update.mockResolvedValue({});
    workspace.status.mockResolvedValue({ running: false });
    workspace.execute.mockImplementation(
      asyncFixture((_owner, _service, operation) =>
        operation === 'backup.list'
          ? { backups: [], limit: 5 }
          : { backup: { id: 'backup-1' } },
      ),
    );
    notifications.create.mockResolvedValue({ id: 'notification' });
    worker = new ServiceSchedulesWorker(
      db as unknown as ConstructorParameters<typeof ServiceSchedulesWorker>[0],
      jobs as unknown as ConstructorParameters<
        typeof ServiceSchedulesWorker
      >[1],
      workspace as unknown as ConstructorParameters<
        typeof ServiceSchedulesWorker
      >[2],
      notifications as unknown as ConstructorParameters<
        typeof ServiceSchedulesWorker
      >[3],
      gateway as unknown as ConstructorParameters<
        typeof ServiceSchedulesWorker
      >[4],
    );
    advance = worker['advance'].bind(worker);
  });
  it('skips a running service unless stopping was explicitly allowed', async () => {
    workspace.status.mockResolvedValue({ running: true });
    await advance(run());
    expect(workspace.execute).not.toHaveBeenCalledWith(
      7,
      'service-1',
      'backup.create',
      testMatch.anything(),
    );
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
    const content = notifications.create.mock.calls[0][1];
    expect(JSON.parse(content.slice('tyravex:schedule:v1:'.length))).toEqual(
      testMatch.objectContaining({
        serviceName: 'Discord Test',
        scheduleName: 'Nightly backup',
        action: 'BACKUP',
        status: 'SKIPPED',
        errorCode: 'STOP_SERVICE_FOR_BACKUP',
      }),
    );
    expect(db.serviceScheduleRun.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          status: 'SKIPPED',
          errorCode: 'STOP_SERVICE_FOR_BACKUP',
        }),
      }),
    );
  });
  it('records the initial running state and queues a graceful stop', async () => {
    workspace.status.mockResolvedValue({ running: true });
    await advance(run({ stopForBackup: true, resumeAfterBackup: true }));
    expect(db.serviceScheduleRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: { wasRunning: true },
    });
    expect(jobs.createScheduledLifecycle).toHaveBeenCalledWith(
      7,
      'service-1',
      'STOP',
      testMatch.objectContaining({
        expectedPhase: 'CLAIMED',
        nextPhase: 'WAIT_STOP',
      }),
    );
    expect(workspace.execute).not.toHaveBeenCalledWith(
      7,
      'service-1',
      'backup.create',
      testMatch.anything(),
    );
  });
  it('creates a backup only after the stop job completed, with the run reservation', async () => {
    db.job.findUnique.mockResolvedValue({ status: 'COMPLETED' });
    await advance(
      run({ phase: 'WAIT_STOP', jobId: 'stop-1', wasRunning: true }),
    );
    expect(workspace.execute).toHaveBeenCalledWith(
      7,
      'service-1',
      'backup.create',
      {},
      false,
      'run-1',
    );
    expect(db.serviceScheduleRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: { phase: 'BACKUP_DONE', backupId: 'backup-1' },
    });
  });
  it('does not start a service that was already stopped', async () => {
    await advance(
      run({ phase: 'BACKUP_DONE', resumeAfterBackup: true, wasRunning: false }),
    );
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
  });
  it('resumes only with explicit consent and a recorded prior running state', async () => {
    await advance(
      run({ phase: 'BACKUP_DONE', resumeAfterBackup: true, wasRunning: true }),
    );
    expect(jobs.createScheduledLifecycle).toHaveBeenCalledWith(
      7,
      'service-1',
      'START',
      testMatch.objectContaining({
        expectedPhase: 'BACKUP_DONE',
        nextPhase: 'WAIT_START',
      }),
    );
  });
  it('never replays a claimed backup phase', async () => {
    await advance(run({ phase: 'BACKUP_EXECUTING' }));
    expect(workspace.execute).not.toHaveBeenCalled();
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
  });
  it('does not resume after an uncertain backup outcome', async () => {
    workspace.execute.mockRejectedValue(new Error('WORKSPACE_OUTCOME_UNKNOWN'));
    await advance(run({ wasRunning: true, resumeAfterBackup: true }));
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
    expect(db.serviceScheduleRun.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ status: 'UNKNOWN' }),
      }),
    );
  });
  it('does not stop a service when the backup limit is already full', async () => {
    workspace.status.mockResolvedValue({ running: true });
    workspace.execute.mockResolvedValue({ backups: [1, 2, 3, 4, 5], limit: 5 });
    await advance(run({ stopForBackup: true, resumeAfterBackup: true }));
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
    expect(db.serviceScheduleRun.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ errorCode: 'BACKUP_LIMIT_REACHED' }),
      }),
    );
  });
  it('does not resume or replay an uncertain backup after a completed stop', async () => {
    db.job.findUnique.mockResolvedValue({ status: 'COMPLETED' });
    workspace.execute.mockRejectedValue(new Error('WORKSPACE_OUTCOME_UNKNOWN'));
    await advance(
      run({
        phase: 'WAIT_STOP',
        jobId: 'stop-1',
        wasRunning: true,
        resumeAfterBackup: true,
      }),
    );
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
    expect(workspace.execute).toHaveBeenCalledTimes(1);
    expect(db.serviceScheduleRun.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ status: 'UNKNOWN' }),
      }),
    );
  });
  it('executes a fixed wipe scope only after stopping and requires a verified backup result', async () => {
    workspace.execute.mockImplementation(
      (_actor: unknown, _service: unknown, operation: string) =>
        Promise.resolve(
          operation === 'backup.list'
            ? { backups: [], limit: 5 }
            : { backup: { id: 'backup-1' }, verified: true },
        ),
    );
    await advance(run({ action: 'RUST_WIPE_MAP', stopForBackup: true }));
    expect(workspace.execute).toHaveBeenCalledWith(
      7,
      'service-1',
      'rust.wipe',
      { path: 'map', force: true },
      false,
      'run-1',
    );
    expect(db.serviceScheduleRun.update).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: { phase: 'BACKUP_DONE', backupId: 'backup-1' },
      }),
    );
  });
  it('never resumes after a failed destructive wipe even when resume was requested', async () => {
    workspace.execute.mockRejectedValue(
      new Error('RUST_WIPE_SAFETY_BACKUP_AVAILABLE'),
    );
    await advance(
      run({
        action: 'RUST_WIPE_ALL',
        phase: 'WAIT_STOP',
        jobId: 'stop-1',
        wasRunning: true,
        stopForBackup: true,
        resumeAfterBackup: true,
      }),
    );
    // A completed stop proceeds to the destructive step; a failed step cannot enter BACKUP_DONE.
    db.job.findUnique.mockResolvedValue({ status: 'COMPLETED' });
    await advance(
      run({
        action: 'RUST_WIPE_ALL',
        phase: 'WAIT_STOP',
        jobId: 'stop-1',
        wasRunning: true,
        stopForBackup: true,
        resumeAfterBackup: true,
      }),
    );
    expect(jobs.createScheduledLifecycle).not.toHaveBeenCalled();
    expect(db.serviceScheduleRun.update).not.toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ phase: 'BACKUP_DONE' }),
      }),
    );
    expect(db.serviceScheduleRun.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ status: 'FAILED' }),
      }),
    );
  });
});
