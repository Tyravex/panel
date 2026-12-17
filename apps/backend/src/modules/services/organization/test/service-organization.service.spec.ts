import { Prisma } from '@prisma/client';
import { defaultServiceOrganization } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceOrganizationService } from '../service-organization.service';
import {
  normalizeOrganization,
  visibleOrganization,
} from '../service-organization.policy';

const groupId = '20d8d719-e2ea-4c62-9d76-0f8221d7927d';
describe('Personal service organization', () => {
  const storage = {
    findUnique: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
    findUniqueOrThrow: jest.fn(),
  };
  const prisma = {
    userServiceOrganization: storage,
    service: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new ServiceOrganizationService(
    prisma as unknown as PrismaService,
  );
  const input = () => ({
    ...defaultServiceOrganization(),
    data: {
      ...defaultServiceOrganization().data,
      order: ['service-one'],
      groups: [
        {
          id: groupId,
          name: 'Production',
          color: 'blue' as const,
          collapsed: false,
          serviceIds: ['service-one'],
        },
      ],
    },
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.service.findMany.mockResolvedValue([{ id: 'service-one' }]);
    storage.findUnique.mockResolvedValue(null);
    storage.updateMany.mockResolvedValue({ count: 1 });
    storage.create.mockImplementation(
      ({
        data,
      }: {
        data: { userId: number; data: Prisma.InputJsonValue };
      }) => ({ ...data, revision: 1 }),
    );
    storage.findUniqueOrThrow.mockResolvedValue({
      revision: 2,
      data: input().data,
    });
    prisma.$transaction.mockImplementation(
      (run: (tx: { userServiceOrganization: typeof storage }) => unknown) =>
        run({ userServiceOrganization: storage }),
    );
  });
  it('returns defaults without creating a row for a new account', async () => {
    expect(await service.get(7)).toEqual(defaultServiceOrganization());
    expect(storage.findUnique).toHaveBeenCalledWith({ where: { userId: 7 } });
    expect(storage.create).not.toHaveBeenCalled();
  });
  it('uses the same owned/member service:view scope as the service list', async () => {
    await service.get(7);
    expect(prisma.service.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { userId: 7 },
          {
            userId: { not: null },
            members: {
              some: { userId: 7, permissions: { has: 'service:view' } },
            },
          },
        ],
      },
      select: { id: true },
    });
  });
  it('removes revoked service IDs from reads without returning or modifying another account', async () => {
    storage.findUnique.mockResolvedValue({
      revision: 4,
      data: {
        ...input().data,
        order: ['service-one', 'private-service'],
        groups: [
          {
            ...input().data.groups[0],
            serviceIds: ['service-one', 'private-service'],
          },
        ],
      },
    });
    const snapshot = await service.get(7);
    expect(JSON.stringify(snapshot)).not.toContain('private-service');
    expect(snapshot.revision).toBe(4);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('creates only personal metadata and never modifies service ownership or permissions', async () => {
    const result = await service.save(7, input());
    expect(result.revision).toBe(1);
    expect(storage.create).toHaveBeenCalledWith({
      data: { userId: 7, data: input().data },
    });
  });
  it('compares the revision inside the write transaction', async () => {
    await service.save(7, { ...input(), revision: 1 });
    expect(storage.updateMany).toHaveBeenCalledWith({
      where: { userId: 7, revision: 1 },
      data: { data: input().data, revision: { increment: 1 } },
    });
  });
  it("rejects stale updates without adopting another tab's layout", async () => {
    storage.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.save(7, { ...input(), revision: 1 })).rejects.toThrow(
      'SERVICE_ORGANIZATION_CONFLICT',
    );
    expect(storage.findUniqueOrThrow).not.toHaveBeenCalled();
  });
  it('treats a concurrent first creation as a revision conflict', async () => {
    storage.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.save(7, input())).rejects.toThrow(
      'SERVICE_ORGANIZATION_CONFLICT',
    );
  });
  it('rejects inaccessible service IDs before opening a write transaction', async () => {
    const request = input();
    request.data.order.push('other-user-service');
    await expect(service.save(7, request)).rejects.toThrow(
      'SERVICE_ORGANIZATION_ACCESS_CHANGED',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it.each(['same-id', 'same-name', 'duplicate-service'])(
    'rejects invalid grouping: %s',
    async (mode) => {
      const request = input();
      request.data.groups.push({
        ...request.data.groups[0],
        id: mode === 'same-id' ? groupId : 'different-id',
        name: mode === 'same-name' ? ' production ' : 'Other',
        serviceIds: mode === 'duplicate-service' ? ['service-one'] : [],
      });
      await expect(service.save(7, request)).rejects.toThrow(
        'SERVICE_ORGANIZATION_INVALID',
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    },
  );
  it('normalizes names and leaves services ungrouped when their group is deleted', () => {
    const data = input().data;
    expect(
      normalizeOrganization({
        ...data,
        groups: [{ ...data.groups[0], name: '  Test  ' }],
      }).groups[0].name,
    ).toBe('Test');
    expect(
      visibleOrganization({ ...data, groups: [] }, new Set(['service-one']))
        .order,
    ).toEqual(['service-one']);
  });
});
