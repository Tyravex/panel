import { testMatch } from '@/common/test/matchers';
import { ServiceSchedulesService } from '../service-schedules.service';

describe('Schedule ownership and revisions', () => {
  const tx = {
    serviceMember: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn(), findFirst: jest.fn() },
    serviceSchedule: {
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    serviceScheduleRun: { count: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: (fn: (transaction: typeof tx) => unknown) => fn(tx),
  };
  const service = new ServiceSchedulesService(
    db as unknown as ConstructorParameters<typeof ServiceSchedulesService>[0],
  );
  const input = {
    name: 'Nightly restart',
    action: 'RESTART',
    cadence: 'DAILY',
    timezone: 'Europe/Warsaw',
    time: '04:00',
    at: null,
    days: [],
    enabled: true,
    stopForBackup: false,
    resumeAfterBackup: false,
  };
  beforeEach(() => {
    jest.resetAllMocks();
    tx.serviceMember.findUnique.mockResolvedValue(null);
    tx.service.findUnique.mockResolvedValue({
      userId: 7,
      installStatus: 'INSTALLED',
    });
    tx.serviceSchedule.count.mockResolvedValue(0);
    tx.serviceScheduleRun.count.mockResolvedValue(0);
    tx.serviceSchedule.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => ({
        ...data,
        id: 'schedule-1',
      }),
    );
  });
  it('rejects another owner under the service row lock', async () => {
    await expect(service.save(8, 'service-1', input)).rejects.toThrow(
      'not found',
    );
    expect(tx.serviceSchedule.create).not.toHaveBeenCalled();
  });
  it('creates an owned schedule without requiring administrator privileges', async () => {
    const result = await service.save(7, 'service-1', input);
    expect(result.ownerId).toBe(7);
    expect(result.nextRunAt).toBeInstanceOf(Date);
  });
  it('rejects stale edits and keeps active history protected from deletion', async () => {
    tx.serviceSchedule.findFirst.mockResolvedValue({
      ...input,
      id: 'schedule-1',
      version: 2,
    });
    await expect(
      service.save(
        7,
        'service-1',
        { enabled: false, version: 1 },
        'schedule-1',
      ),
    ).rejects.toThrow('SCHEDULE_CHANGED');
    tx.serviceScheduleRun.count.mockResolvedValue(1);
    await expect(
      service.remove(7, 'service-1', 'schedule-1', 2),
    ).rejects.toThrow('SCHEDULE_RUNNING');
    expect(tx.serviceSchedule.update).not.toHaveBeenCalled();
  });
  it('soft-deletes the rule while retaining its executions', async () => {
    tx.serviceSchedule.findFirst.mockResolvedValue({
      ...input,
      id: 'schedule-1',
      version: 2,
    });
    await service.remove(7, 'service-1', 'schedule-1', 2);
    expect(tx.serviceSchedule.update).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({
          enabled: false,
          deletedAt: testMatch.any(Date),
        }),
      }),
    );
  });
  it('lets the owner disable future occurrences while an execution is running', async () => {
    tx.serviceSchedule.findFirst.mockResolvedValue({
      ...input,
      id: 'schedule-1',
      ownerId: 7,
      version: 2,
    });
    tx.serviceScheduleRun.count.mockResolvedValue(1);
    tx.serviceSchedule.update.mockResolvedValue({
      ...input,
      id: 'schedule-1',
      enabled: false,
      version: 3,
    });
    await expect(
      service.save(
        7,
        'service-1',
        { enabled: false, version: 2 },
        'schedule-1',
      ),
    ).resolves.toEqual(testMatch.objectContaining({ enabled: false }));
    expect(tx.serviceSchedule.update).toHaveBeenCalledWith(
      testMatch.objectContaining({
        data: testMatch.objectContaining({ enabled: false, nextRunAt: null }),
      }),
    );
  });
});
