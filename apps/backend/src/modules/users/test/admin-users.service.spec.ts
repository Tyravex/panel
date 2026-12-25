import { testMatch } from '@/common/test/matchers';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminUsersService } from '../admin-users.service';
import type { PluginUsersPageInput } from '../../plugins/sdk/backend-plugin';

describe('AdminUsersService', () => {
  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const service = new AdminUsersService(prisma as never);

  beforeEach(() => jest.clearAllMocks());

  it('returns a paginated, safe user list', async () => {
    prisma.user.count.mockReturnValue(Promise.resolve(1));
    prisma.user.findMany.mockReturnValue(
      Promise.resolve([{ id: 1, username: 'tester' }]),
    );
    prisma.$transaction.mockResolvedValue([1, [{ id: 1, username: 'tester' }]]);
    const result = await service.list('1', 'test');
    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      testMatch.objectContaining({
        skip: 0,
        take: 20,
        select: expect.not.objectContaining({
          password: true,
        }) as jest.AsymmetricMatcher,
      }),
    );
  });

  it('rejects invalid pages', async () => {
    await expect(service.list('0')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list('abc')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each([
    ['enabled', { enabledAt: new Date('2026-12-14T10:00:00Z') }, true],
    ['not configured', null, false],
    ['pending or disabled', { enabledAt: null }, false],
  ])(
    'exposes only the activation flag for %s 2FA',
    async (_label, mfa, enabled) => {
      const user = { id: 1, username: 'tester', mfa };
      prisma.user.findMany.mockReturnValue(Promise.resolve([user]));
      prisma.$transaction.mockResolvedValue([1, [user]]);
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.list();
      expect(result.items[0]).toEqual({
        id: 1,
        username: 'tester',
        twoFactorEnabled: enabled,
      });
      expect(await service.get(1)).toEqual(result.items[0]);
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        testMatch.objectContaining({
          select: testMatch.objectContaining({
            mfa: { select: { enabledAt: true } },
          }),
        }),
      );
    },
  );

  it('preserves the activation flag and plugin fields when a plugin loads the user page', async () => {
    const user = { id: 1, username: 'tester', mfa: { enabledAt: new Date() } };
    prisma.user.findMany.mockResolvedValue([user]);
    const plugins = {
      usersPage: jest.fn(
        async (input: PluginUsersPageInput<{ id: number }>) => ({
          items: (await input.loadUsers(prisma as never, [1])).map(
            (account) => ({
              ...account,
              lastLoginAt: '2026-12-14T10:00:00Z',
            }),
          ),
          total: 1,
          metadata: { userLastSeenEnabled: true },
        }),
      ),
    };
    const withPlugin = new AdminUsersService(prisma as never, plugins as never);
    const result = await withPlugin.list();
    expect(result).toMatchObject({
      userLastSeenEnabled: true,
      items: [
        { id: 1, twoFactorEnabled: true, lastLoginAt: '2026-12-14T10:00:00Z' },
      ],
    });
    expect(result.items[0]).not.toHaveProperty('mfa');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not report disabled 2FA when activation data is unavailable', async () => {
    const user = { id: 1, username: 'tester' };
    prisma.user.findMany.mockResolvedValue([user]);
    prisma.$transaction.mockResolvedValue([1, [user]]);
    prisma.user.findUnique.mockResolvedValue(user);

    const result = await service.list();
    expect(result.items[0]).not.toHaveProperty('twoFactorEnabled');
    expect(await service.get(1)).not.toHaveProperty('twoFactorEnabled');
  });

  it('rejects oversized search', async () => {
    await expect(service.list('1', 'x'.repeat(101))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('returns 404 for a missing user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.get(123)).rejects.toBeInstanceOf(NotFoundException);
  });
});
