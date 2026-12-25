import { asyncFixture } from '@/common/test/async-fixture';
import {
  AccountActivityService,
  activityQuery,
} from '../account-activity.service';
describe('account activity ownership and projection', () => {
  it('fixes the actor even if another actor is provided in query input', () => {
    expect(
      activityQuery(7, { actorId: 8, days: 7, group: 'credentials' }).where
        .actorId,
    ).toBe(7);
  });
  it.each([
    { page: 0 },
    { page: 1.5 },
    { page: 1001 },
    { days: 365 },
    { group: '__proto__' },
  ])('rejects invalid filters %j', (query) =>
    expect(() => activityQuery(7, query)).toThrow(),
  );
  it('never returns arbitrary audit metadata or snapshots', async () => {
    const service = new AccountActivityService({
      adminAuditLog: {
        findMany: asyncFixture(() => [
          {
            id: 'event',
            action: 'ACCOUNT_LOGIN',
            createdAt: new Date(),
            metadata: {
              ipAddress: '192.0.2.1',
              userAgent: 'test',
              secret: 'must-not-leak',
              note: 'private',
            },
          },
        ]),
      },
    } as never);
    const result = await service.list(7, {});
    expect(result.items[0].ipAddress).toBe('192.0.2.1');
    expect(JSON.stringify(result)).not.toContain('must-not-leak');
    expect(result.items[0]).not.toHaveProperty('metadata');
  });
});
