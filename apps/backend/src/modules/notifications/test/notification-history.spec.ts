import { NotificationsService } from '../notifications.service';
describe('notification history', () => {
  const findMany = jest.fn<
    Promise<{ id: number }[]>,
    [{ take: number; orderBy: { id: string }; where: { AND: unknown[] } }]
  >();
  const service = new NotificationsService({
    notification: { findMany },
  } as never);
  it('scopes search and status filters to the owner and returns a bounded cursor page', async () => {
    findMany.mockResolvedValue([{ id: 30 }, { id: 29 }, { id: 28 }]);
    await expect(
      service.history(7, {
        cursor: 40,
        limit: 2,
        status: 'warning',
        serviceId: 'service-1',
        q: 'backup',
      }),
    ).resolves.toMatchObject({
      items: [{ id: 30 }, { id: 29 }],
      nextCursor: 29,
    });
    const request = findMany.mock.calls[0][0];
    expect(request.take).toBe(3);
    expect(request.orderBy).toEqual({ id: 'desc' });
    expect(request.where.AND).toContainEqual({ userId: 7 });
    expect(request.where.AND).toContainEqual({ id: { lt: 40 } });
    expect(request.where.AND).toContainEqual({
      OR: ['content', 'resourceName', 'resourceId', 'eventKey'].map(
        (field) => ({ [field]: { contains: 'backup', mode: 'insensitive' } }),
      ),
    });
    expect(request.where.AND).toContainEqual({ severity: 'warning' });
    expect(request.where.AND).toContainEqual({ resourceId: 'service-1' });
  });
});
