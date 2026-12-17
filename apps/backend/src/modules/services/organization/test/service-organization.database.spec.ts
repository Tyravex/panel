import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { defaultServiceOrganization } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ServiceOrganizationService } from '../service-organization.service';

describe('Personal service layouts on isolated PostgreSQL', () => {
  const marker = randomUUID();
  let db: PrismaService, organization: ServiceOrganizationService;
  let owner: number,
    member: number,
    stranger: number,
    category: string,
    service: string;
  const previous = process.env.DATABASE_URL;
  beforeAll(async () => {
    process.env.DATABASE_URL = requireIntegrationDatabase();
    db = new PrismaService();
    await db.$connect();
    const createUser = async (label: string) =>
      (
        await db.user.create({
          data: {
            username: `organization_${label}_${marker}`,
            email: `${label}_${marker}@test.invalid`,
            password: 'unused-test-fixture',
          },
        })
      ).id;
    owner = await createUser('owner');
    member = await createUser('member');
    stranger = await createUser('stranger');
    category = (
      await db.serviceCategory.create({
        data: { key: `organization_${marker}`, name: 'Organization fixture' },
      })
    ).id;
    service = (
      await db.service.create({
        data: {
          name: 'Organization fixture',
          userId: owner,
          categoryId: category,
        },
      })
    ).id;
    organization = new ServiceOrganizationService(db);
  });
  beforeEach(async () => {
    await db.userServiceOrganization.deleteMany({
      where: { userId: { in: [owner, member, stranger] } },
    });
    await db.serviceMember.deleteMany({ where: { serviceId: service } });
  });
  afterAll(async () => {
    if (db) {
      if (service) await db.service.deleteMany({ where: { id: service } });
      if (category)
        await db.serviceCategory.deleteMany({ where: { id: category } });
      await db.user.deleteMany({
        where: { username: { startsWith: 'organization_', endsWith: marker } },
      });
      await db.$disconnect();
    }
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  });
  function input() {
    const snapshot = defaultServiceOrganization();
    snapshot.data.order = [service];
    snapshot.data.groups = [
      {
        id: randomUUID(),
        name: 'Private group',
        color: 'blue',
        collapsed: false,
        serviceIds: [service],
      },
    ];
    return snapshot;
  }
  it('creates no preference rows on reads and isolates layouts by authenticated user', async () => {
    expect(await organization.get(owner)).toEqual(defaultServiceOrganization());
    expect(
      await db.userServiceOrganization.count({
        where: { userId: { in: [owner, member, stranger] } },
      }),
    ).toBe(0);
    await organization.save(owner, input());
    expect((await organization.get(owner)).revision).toBe(1);
    expect(await organization.get(stranger)).toEqual(
      defaultServiceOrganization(),
    );
    expect(
      await db.service.findUnique({
        where: { id: service },
        select: { userId: true, members: true },
      }),
    ).toEqual({ userId: owner, members: [] });
  });
  it('allows exactly one concurrent first save and one write per later revision', async () => {
    const initial = await Promise.allSettled([
      organization.save(owner, input()),
      organization.save(owner, input()),
    ]);
    expect(
      initial.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      initial.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
    const saved = await organization.get(owner);
    const updates = await Promise.allSettled([
      organization.save(owner, saved),
      organization.save(owner, saved),
    ]);
    expect(
      updates.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    const failed = updates.find(
      (result) => result.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(failed.reason).toMatchObject({
      message: 'SERVICE_ORGANIZATION_CONFLICT',
    });
    expect((await organization.get(owner)).revision).toBe(2);
  });
  it('prunes revoked membership without exposing IDs and refuses stale assignments', async () => {
    await db.serviceMember.create({
      data: {
        serviceId: service,
        userId: member,
        permissions: ['service:view'],
      },
    });
    const saved = await organization.save(member, input());
    await db.serviceMember.deleteMany({
      where: { serviceId: service, userId: member },
    });
    const visible = await organization.get(member);
    expect(visible.data.order).toEqual([]);
    expect(visible.data.groups[0].serviceIds).toEqual([]);
    await expect(organization.save(member, saved)).rejects.toMatchObject({
      message: 'SERVICE_ORGANIZATION_ACCESS_CHANGED',
    });
    await expect(organization.save(stranger, input())).rejects.toMatchObject({
      message: 'SERVICE_ORGANIZATION_ACCESS_CHANGED',
    });
  });
  it('retains SQL shape/revision checks and cascades only the deleted account layout', async () => {
    await expect(
      db.userServiceOrganization.create({ data: { userId: owner, data: {} } }),
    ).rejects.toBeDefined();
    await expect(
      db.userServiceOrganization.create({
        data: {
          userId: owner,
          revision: 0,
          data: defaultServiceOrganization()
            .data as unknown as Prisma.InputJsonValue,
        },
      }),
    ).rejects.toBeDefined();
    await organization.save(owner, input());
    await organization.save(stranger, defaultServiceOrganization());
    await db.user.delete({ where: { id: stranger } });
    expect(
      await db.userServiceOrganization.findUnique({
        where: { userId: stranger },
      }),
    ).toBeNull();
    expect((await organization.get(owner)).revision).toBe(1);
    // Recreate the fixture so test order never affects cleanup or subsequent assertions.
    stranger = (
      await db.user.create({
        data: {
          username: `organization_recreated_${marker}`,
          email: `recreated_${marker}@test.invalid`,
          password: 'unused-test-fixture',
        },
      })
    ).id;
  });
});
