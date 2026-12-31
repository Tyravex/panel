import { ServiceSchedulesService } from '../service-schedules.service';
import { validateSchedule } from '../schedule-time';
import { schedulePermissions } from '../schedule-access';

describe('Explicit Rust wipe scheduling consent', () => {
  const draft = {
    name: 'Weekly Rust map',
    action: 'RUST_WIPE_MAP',
    cadence: 'WEEKLY',
    timezone: 'UTC',
    time: '04:00',
    days: [4],
    at: null,
    enabled: true,
    stopForBackup: true,
    resumeAfterBackup: false,
  };
  const tx = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    serviceMember: { findUnique: jest.fn() },
    service: { findUnique: jest.fn(), findFirst: jest.fn() },
    serviceSchedule: {
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    serviceScheduleRun: { count: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: async (fn: (v: typeof tx) => unknown) => fn(tx),
  };
  const service = new ServiceSchedulesService(
    db as unknown as ConstructorParameters<typeof ServiceSchedulesService>[0],
  );
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ ready: false }]);
    tx.service.findUnique.mockResolvedValue({
      id: 's',
      userId: 7,
      installStatus: 'INSTALLED',
      egg: { key: 'tyravex.rust.vanilla' },
      eggConfiguration: { profileId: 'auto-wipe' },
    });
    tx.serviceSchedule.count.mockResolvedValue(0);
    tx.serviceScheduleRun.count.mockResolvedValue(0);
    tx.serviceSchedule.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => ({
        id: 'schedule-1',
        ...data,
      }),
    );
  });
  it('rejects profile-only selection as permission to wipe', async () => {
    await expect(service.save(7, 's', draft)).rejects.toThrow(
      'RUST_WIPE_CONFIRMATION_REQUIRED',
    );
    expect(tx.serviceSchedule.create).not.toHaveBeenCalled();
  });
  it('requires the selected profile and does not persist one-request consent', async () => {
    tx.service.findUnique.mockResolvedValueOnce({
      id: 's',
      userId: 7,
      installStatus: 'INSTALLED',
      egg: { key: 'tyravex.rust.vanilla' },
      eggConfiguration: { profileId: 'standard' },
    });
    await expect(
      service.save(7, 's', { ...draft, wipeConfirmed: true }),
    ).rejects.toThrow('RUST_WIPE_PROFILE_REQUIRED');
    const result = await service.save(7, 's', {
      ...draft,
      wipeConfirmed: true,
    });
    expect(result.action).toBe('RUST_WIPE_MAP');
    expect(result).not.toHaveProperty('wipeConfirmed');
  });
  it('requires stopping and additional destructive privileges for both scopes', () => {
    expect(() => validateSchedule({ ...draft, stopForBackup: false })).toThrow(
      'INVALID_SCHEDULE_OPTIONS',
    );
    expect(schedulePermissions(draft)).toEqual(
      expect.arrayContaining([
        'service:files:write',
        'service:files:secrets',
        'service:backups:create',
        'service:power:stop',
      ]),
    );
    expect(validateSchedule({ ...draft, enabled: false })).toMatchObject({
      enabled: false,
      action: 'RUST_WIPE_MAP',
    });
  });
});
