import type { PrismaService } from '@/prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import { AlertDeliveryHistoryService } from '../management/alert-delivery-history.service';
describe('Administrative delivery history filters', () => {
  const findMany = jest
    .fn<Promise<[]>, [Prisma.NotificationDeliveryFindManyArgs]>()
    .mockResolvedValue([]);
  const service = new AlertDeliveryHistoryService({
    notificationDelivery: { findMany },
  } as unknown as PrismaService);
  const actor = {
    id: 7,
    username: 'admin',
    permissions: ['system:read', 'mail:read', 'node:read'],
  };
  beforeEach(() => findMany.mockClear());
  it('combines resource access with event, severity and recipient rather than replacing it', async () => {
    await service.list(actor, {
      event: 'nodeOffline',
      severity: 'critical',
      userId: '12',
    });
    const filter = findMany.mock.calls[0][0].where
      ?.notification as Prisma.NotificationWhereInput;
    for (const clause of [
      { audience: 'ADMIN' },
      { eventKey: 'nodeOffline' },
      { severity: 'critical' },
      { userId: 12 },
    ])
      expect(filter.AND).toContainEqual(clause);
    expect(filter.AND).toHaveLength(5);
    const where = JSON.stringify(findMany.mock.calls[0]);
    expect(where).toContain('nodeOffline');
    expect(where).toContain('backupFailed');
  });
  it.each([
    { userId: '0' },
    { userId: '2147483648' },
    { userId: ['7'] },
    { event: 'arbitrary' },
    { severity: 'untrusted' },
    { sql: 'true' },
  ])('rejects invalid filters before querying: %j', async (query) => {
    await expect(service.list(actor, query)).rejects.toThrow(
      'INVALID_DELIVERY_FILTER',
    );
    expect(findMany).not.toHaveBeenCalled();
  });
});
