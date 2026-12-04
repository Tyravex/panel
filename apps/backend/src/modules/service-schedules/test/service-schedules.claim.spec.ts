import { ServiceSchedulesWorker } from '../service-schedules.worker';

describe('Calendar occurrence claims', () => {
  const tx = {
    $queryRaw: jest.fn(),
    serviceSchedule: { findUnique: jest.fn(), update: jest.fn() },
    serviceScheduleRun: {
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    job: { count: jest.fn() },
    serviceWorkspaceOperation: { count: jest.fn() },
  };
  const db = { $transaction: (fn: any) => fn(tx) };
  let claim: (id: string, service: string) => Promise<void>;
  beforeEach(() => {
    jest.resetAllMocks();
    tx.serviceScheduleRun.create.mockResolvedValue({ id: 'run-1' });
    tx.serviceScheduleRun.count.mockResolvedValue(0);
    tx.job.count.mockResolvedValue(0);
    tx.serviceWorkspaceOperation.count.mockResolvedValue(0);
    tx.serviceScheduleRun.findUnique.mockResolvedValue(null);
    const worker = new ServiceSchedulesWorker(
      db as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    claim = (worker as any).claim.bind(worker);
  });
  const schedule = (patch: object = {}) => ({
    id: 'rule-1',
    serviceId: 'service-1',
    ownerId: 7,
    enabled: true,
    action: 'STOP',
    cadence: 'ONCE',
    timezone: 'Europe/Warsaw',
    at: new Date(Date.now() - 1000),
    nextRunAt: new Date(Date.now() - 1000),
    time: null,
    days: [],
    stopForBackup: false,
    resumeAfterBackup: false,
    service: { userId: 7, nodeId: 'node-1', installStatus: 'INSTALLED' },
    owner: { isActive: true },
    ...patch,
  });
  it('records an overdue occurrence without starting it and disables a consumed one-shot', async () => {
    tx.serviceSchedule.findUnique.mockResolvedValue(
      schedule({
        at: new Date(Date.now() - 3600000),
        nextRunAt: new Date(Date.now() - 3600000),
      }),
    );
    await claim('rule-1', 'service-1');
    expect(tx.serviceScheduleRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'SKIPPED',
          errorCode: 'SCHEDULE_MISSED',
        }),
      }),
    );
    expect(tx.serviceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ enabled: false, nextRunAt: null }),
      }),
    );
  });
  it('does not create another execution for an already claimed occurrence', async () => {
    tx.serviceSchedule.findUnique.mockResolvedValue(schedule());
    tx.serviceScheduleRun.findUnique.mockResolvedValue({ id: 'existing-run' });
    await claim('rule-1', 'service-1');
    expect(tx.serviceScheduleRun.create).not.toHaveBeenCalled();
  });
  it('disables the previous owner rule after a service transfer', async () => {
    tx.serviceSchedule.findUnique.mockResolvedValue(
      schedule({
        service: { userId: 99, nodeId: 'node-1', installStatus: 'INSTALLED' },
      }),
    );
    await claim('rule-1', 'service-1');
    expect(tx.serviceScheduleRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'SKIPPED',
          errorCode: 'SCHEDULE_OWNER_CHANGED',
        }),
      }),
    );
  });
});
