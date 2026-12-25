import { testMatch } from '@/common/test/matchers';
import {
  assertSessionActive,
  enforceSessionIdle,
} from '../session-idle.policy';
import { SessionIdleService } from '../session-idle.service';
import type { PrismaService } from '@/prisma/prisma.service';
describe('Idle session policy', () => {
  const now = Date.UTC(2026, 10, 19, 12);
  it('keeps the default disabled regardless of background requests', () =>
    expect(() =>
      assertSessionActive({ lastActivityAt: new Date(0) }, null, now),
    ).not.toThrow());
  it('rejects at the exact inactivity boundary', () => {
    expect(() =>
      assertSessionActive(
        { lastActivityAt: new Date(now - 15 * 60000) },
        15,
        now,
      ),
    ).toThrow('SESSION_IDLE_EXPIRED');
    expect(() =>
      assertSessionActive(
        { lastActivityAt: new Date(now - 15 * 60000 + 1) },
        15,
        now,
      ),
    ).not.toThrow();
  });
  it('revokes expired sessions permanently', async () => {
    const prisma = {
      session: {
        updateMany: jest.fn<
          Promise<unknown>,
          [{ data: Record<string, unknown> }]
        >(),
      },
    };
    await expect(
      enforceSessionIdle(
        prisma as unknown as PrismaService,
        { lastActivityAt: new Date(0) },
        15,
        'session',
        42,
      ),
    ).rejects.toThrow();
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        where: testMatch.objectContaining({
          id: 'session',
          userId: 42,
          revokedAt: null,
        }),
        data: { revokedAt: testMatch.any(Date) },
      }),
    );
  });
  it('accepts a heartbeat committed between the session read and expiration check', async () => {
    const prisma = {
      session: {
        updateMany: jest
          .fn<Promise<unknown>, [{ data: Record<string, unknown> }]>()
          .mockResolvedValue({ count: 0 }),
        findFirst: jest.fn().mockResolvedValue({ lastActivityAt: new Date() }),
      },
    };
    await expect(
      enforceSessionIdle(
        prisma as unknown as PrismaService,
        { lastActivityAt: new Date(0) },
        15,
        'session',
        42,
      ),
    ).resolves.toBeUndefined();
    expect(prisma.session.findFirst).toHaveBeenCalledWith(
      testMatch.objectContaining({
        where: testMatch.objectContaining({
          id: 'session',
          userId: 42,
          revokedAt: null,
        }),
      }),
    );
  });
  it.each([
    {},
    null,
    [],
    { minutes: 0 },
    { minutes: 14 },
    { minutes: 15, userId: 7 },
    { minutes: '15' },
    'x',
  ])(
    'rejects unsupported preferences without accessing persistence',
    async (input) => {
      const tx = jest.fn();
      await expect(
        new SessionIdleService({
          $transaction: tx,
        } as unknown as PrismaService).save(42, 'session', input),
      ).rejects.toThrow();
      expect(tx).not.toHaveBeenCalled();
    },
  );
  it('GET does not extend activity and checks session ownership', async () => {
    const prisma = {
      user: {
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ sessionIdleMinutes: 15 }),
      },
      session: {
        findFirst: jest.fn().mockResolvedValue({
          lastActivityAt: new Date(),
          expiresAt: new Date(Date.now() + 60000),
        }),
        updateMany: jest.fn<
          Promise<unknown>,
          [{ data: Record<string, unknown> }]
        >(),
      },
    };
    await new SessionIdleService(prisma as unknown as PrismaService).read(
      42,
      'session',
    );
    expect(prisma.session.findFirst).toHaveBeenCalledWith(
      testMatch.objectContaining({
        where: testMatch.objectContaining({
          id: 'session',
          userId: 42,
          revokedAt: null,
        }),
      }),
    );
    expect(prisma.session.updateMany).not.toHaveBeenCalled();
  });
  it('cannot touch a session past its idle cutoff', async () => {
    const prisma = {
      user: {
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ sessionIdleMinutes: 15 }),
      },
      session: {
        findFirst: jest.fn().mockResolvedValue({
          lastActivityAt: new Date(0),
          expiresAt: new Date(Date.now() + 60000),
        }),
        updateMany: jest.fn<
          Promise<unknown>,
          [{ data: Record<string, unknown> }]
        >(),
      },
    };
    await expect(
      new SessionIdleService(prisma as unknown as PrismaService).activity(
        42,
        'session',
      ),
    ).rejects.toThrow('SESSION_IDLE_EXPIRED');
    expect(prisma.session.updateMany).toHaveBeenCalledTimes(1);
    expect(
      (prisma.session.updateMany.mock.calls[0][0] as { data: unknown }).data,
    ).toHaveProperty('revokedAt');
  });
});
