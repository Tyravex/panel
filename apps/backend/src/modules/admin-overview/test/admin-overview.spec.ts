import { AdminOverviewController } from '../admin-overview.module';
import type { PrismaService } from '@/prisma/prisma.service';
describe('Overview permission filtering', () => {
  const prisma = {
    service: { groupBy: jest.fn() },
    user: { count: jest.fn() },
    node: { findMany: jest.fn() },
    egg: { groupBy: jest.fn() },
    plugin: { groupBy: jest.fn() },
    job: { count: jest.fn() },
  };
  beforeEach(() => jest.resetAllMocks());
  it('does not query unrelated domains for a user-reader', async () => {
    prisma.user.count.mockResolvedValue(3);
    const result = await new AdminOverviewController(
      prisma as unknown as PrismaService,
    ).overview({ user: { permissions: ['user:read'] } });
    expect(result.users).toBe(3);
    expect(result.services).toBeNull();
    expect(result.nodes).toBeNull();
    expect(prisma.service.groupBy).not.toHaveBeenCalled();
    expect(prisma.node.findMany).not.toHaveBeenCalled();
    expect(prisma.egg.groupBy).not.toHaveBeenCalled();
    expect(prisma.job.count).not.toHaveBeenCalled();
  });
  it('rejects a user with no administrative permissions', async () => {
    await expect(
      new AdminOverviewController(prisma as unknown as PrismaService).overview({
        user: { permissions: [] },
      }),
    ).rejects.toThrow();
    expect(prisma.user.count).not.toHaveBeenCalled();
  });
});
