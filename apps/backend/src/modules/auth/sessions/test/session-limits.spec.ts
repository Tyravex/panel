import { assertSessionActive } from '../session-idle.policy';
import { admitSession } from '../session-admission';
import type { PrismaService } from '@/prisma/prisma.service';
import { AuthService } from '../../auth.service';
import { DEFAULT_CONFIGURATION } from '@shared/types';

describe('Session lifetime and admission limits', () => {
  it('sets refresh token expiry from the admitted session even when cached policy is older', async () => {
    const previousSecret = process.env.JWT_REFRESH_SECRET;
    process.env.JWT_REFRESH_SECRET = 'session-limit-test-secret';
    const sign = jest
      .fn<string, [Record<string, unknown>, Record<string, unknown>]>()
      .mockReturnValue('test-token');
    const session = {
      id: 'admitted',
      expiresAt: new Date(Date.now() + 7200000),
    };
    const tx = {
      $queryRaw: jest.fn(),
      systemConfiguration: {
        findUnique: jest.fn().mockResolvedValue({
          value: {
            ...DEFAULT_CONFIGURATION.security,
            absoluteLifetimeHours: 2,
          },
        }),
      },
      session: { create: jest.fn().mockResolvedValue(session) },
    };
    const prisma = {
      $transaction: (work: (client: typeof tx) => unknown) => work(tx),
    };
    const auth = new AuthService(
      prisma as unknown as PrismaService,
      { sign } as never,
      { disconnectSession: jest.fn() } as never,
      undefined,
      {
        read: () => Promise.resolve({ value: DEFAULT_CONFIGURATION.security }),
      } as never,
    );
    try {
      await auth.login({ id: 42, email: 'test@test.invalid' } as never);
      const options = sign.mock.calls[1][1];
      expect(options.expiresIn).toBeGreaterThanOrEqual(7198);
      expect(options.expiresIn).toBeLessThanOrEqual(7200);
    } finally {
      if (previousSecret === undefined) delete process.env.JWT_REFRESH_SECRET;
      else process.env.JWT_REFRESH_SECRET = previousSecret;
    }
  });
  it('expires at the absolute boundary despite recent activity', () => {
    const now = Date.now();
    expect(() =>
      assertSessionActive(
        { createdAt: new Date(now - 3600000), lastActivityAt: new Date(now) },
        30,
        now,
        1,
      ),
    ).toThrow('SESSION_LIFETIME_EXPIRED');
    expect(() =>
      assertSessionActive(
        { createdAt: new Date(now - 3599999), lastActivityAt: new Date(now) },
        30,
        now,
        1,
      ),
    ).not.toThrow();
  });
  it('revokes oldest sessions inside the admission transaction', async () => {
    const tx = {
      $queryRaw: jest.fn(),
      session: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'newer' },
            { id: 'older' },
            { id: 'oldest' },
          ]),
        updateMany: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'admitted' }),
      },
    };
    const prisma = {
      $transaction: (work: (value: typeof tx) => unknown) => work(tx),
    };
    const result = await admitSession(
      prisma as unknown as PrismaService,
      { userId: 42, expiresAt: new Date(Date.now() + 1000) },
      2,
    );
    expect(result.revokedIds).toEqual(['older', 'oldest']);
    expect(tx.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['older', 'oldest'] }, userId: 42, revokedAt: null },
      }),
    );
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
