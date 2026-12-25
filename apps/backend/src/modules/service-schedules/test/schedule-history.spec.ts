import { loadScheduleHistory } from '../schedule-history';
describe('Schedule history ownership and pagination', () => {
  const db = {
    service: { findFirst: jest.fn(), findUnique: jest.fn() },
    serviceScheduleRun: { findFirst: jest.fn(), findMany: jest.fn() },
  };
  beforeEach(() => {
    jest.resetAllMocks();
    db.service.findUnique.mockResolvedValue({ userId: 7 });
    db.service.findFirst.mockResolvedValue({ id: 'service-1' });
    db.serviceScheduleRun.findFirst.mockResolvedValue({ id: 'cursor' });
    db.serviceScheduleRun.findMany.mockResolvedValue([]);
  });
  it('rejects another service owner before returning any history', async () => {
    db.service.findFirst.mockResolvedValue(null);
    await expect(
      loadScheduleHistory(
        db as unknown as Parameters<typeof loadScheduleHistory>[0],
        7,
        'service-1',
        {},
      ),
    ).rejects.toThrow('not found');
    expect(db.serviceScheduleRun.findMany).not.toHaveBeenCalled();
  });
  it('rejects foreign cursors and unsupported filters', async () => {
    db.serviceScheduleRun.findFirst.mockResolvedValue(null);
    await expect(
      loadScheduleHistory(
        db as unknown as Parameters<typeof loadScheduleHistory>[0],
        7,
        'service-1',
        { cursor: 'foreign' },
      ),
    ).rejects.toThrow('INVALID_HISTORY_CURSOR');
    await expect(
      loadScheduleHistory(
        db as unknown as Parameters<typeof loadScheduleHistory>[0],
        7,
        'service-1',
        { status: 'anything' },
      ),
    ).rejects.toThrow('INVALID_HISTORY_FILTER');
  });
  it('bounds each page and retains the selected service and filters', async () => {
    db.serviceScheduleRun.findMany.mockResolvedValue(
      Array.from({ length: 26 }, (_, index) => ({ id: `run-${index}` })),
    );
    const result = await loadScheduleHistory(
      db as unknown as Parameters<typeof loadScheduleHistory>[0],
      7,
      'service-1',
      {
        status: 'FAILED',
      },
    );
    expect(result.runs).toHaveLength(25);
    expect(result.nextCursor).toBe('run-24');
    expect(db.serviceScheduleRun.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { serviceId: 'service-1', status: 'FAILED' },
        take: 26,
      }),
    );
  });
});
