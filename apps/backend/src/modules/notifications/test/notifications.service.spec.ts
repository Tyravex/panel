import { NotificationsService } from '../notifications.service';
import { PrismaService } from '@/prisma/prisma.service';

describe('NotificationsService', () => {
  const executeRaw = jest.fn();

  const service = new NotificationsService({
    $executeRaw: executeRaw,
  } as unknown as PrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('marks a notification as read only for its owner', async () => {
    executeRaw.mockResolvedValue(1);

    await expect(service.markAsRead(10, 2)).resolves.toBe(true);

    expect(executeRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.arrayContaining([10, 2]) as unknown,
        sql: expect.stringContaining('n."userId" = ?') as unknown,
      }),
    );
  });

  it('does not report success when no owned notification matches', async () => {
    executeRaw.mockResolvedValue(0);

    await expect(service.markAsRead(10, 2)).resolves.toBe(false);

    expect(executeRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.arrayContaining([10, 2]) as unknown,
        sql: expect.stringContaining('n."userId" = ?') as unknown,
      }),
    );
  });

  it('rejects invalid IDs without querying the database', async () => {
    await expect(service.markAsRead(0, 2)).resolves.toBeNull();
    await expect(service.markAsRead(10, 0)).resolves.toBeNull();

    expect(executeRaw).not.toHaveBeenCalled();
  });
  it('marks only unread notifications of the specified owner as read', async () => {
    executeRaw.mockResolvedValue(3);
    await expect(service.markAllAsRead(2)).resolves.toEqual({ count: 3 });
    expect(executeRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.arrayContaining([2]) as unknown,
        sql: expect.stringContaining('n."userId" = ?') as unknown,
      }),
    );
  });
  it('never allows an empty owner filter for bulk marking', async () => {
    await expect(
      service.markAllAsRead(undefined as unknown as number),
    ).resolves.toEqual({ count: 0 });
    await expect(service.markAllAsRead(0)).resolves.toEqual({ count: 0 });
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
