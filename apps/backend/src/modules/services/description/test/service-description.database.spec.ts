import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ServiceDescriptionService } from '../service-description.service';
import { ServicesService } from '../../services.service';

const url = requireIntegrationDatabase();
describe('Service descriptions on isolated PostgreSQL', () => {
  let db: PrismaService,
    descriptions: ServiceDescriptionService,
    ownerId: number,
    otherId: number,
    categoryId: string,
    serviceId: string;
  const previous = process.env.DATABASE_URL,
    run = randomUUID();
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    descriptions = new ServiceDescriptionService(db);
    ownerId = (
      await db.user.create({
        data: {
          username: 'description_owner_' + run,
          email: run + '@owner.test.invalid',
          password: 'fixture-not-a-login',
        },
      })
    ).id;
    otherId = (
      await db.user.create({
        data: {
          username: 'description_other_' + run,
          email: run + '@other.test.invalid',
          password: 'fixture-not-a-login',
        },
      })
    ).id;
    categoryId = (
      await db.serviceCategory.create({
        data: { key: 'description_' + run, name: 'Description fixture' },
      })
    ).id;
    serviceId = (
      await db.service.create({
        data: {
          name: 'Description fixture',
          categoryId,
          userId: ownerId,
          installStatus: 'INSTALLED',
        },
      })
    ).id;
  });
  afterAll(async () => {
    try {
      if (serviceId) {
        await db.adminAuditLog.deleteMany({ where: { targetId: serviceId } });
        await db.service.deleteMany({ where: { id: serviceId } });
      }
      if (categoryId)
        await db.serviceCategory.delete({ where: { id: categoryId } });
      await db.user.deleteMany({
        where: { id: { in: [ownerId, otherId].filter(Boolean) } },
      });
      await db.$disconnect();
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
  it('persists owner text and exposes only public card fields without changing installation state', async () => {
    const initial = await db.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(initial.description).toBeNull();
    const saved = await descriptions.update(ownerId, serviceId, {
      description: '  My Minecraft community\r\nWelcome!  ',
      expectedUpdatedAt: initial.updatedAt.toISOString(),
    });
    expect(saved.description).toBe('My Minecraft community\nWelcome!');
    expect(
      (await new ServicesService(db).getUserServices(ownerId))[0],
    ).toMatchObject({
      id: serviceId,
      description: saved.description,
      connectionAddress: null,
      installStatus: 'INSTALLED',
    });
    expect(
      await db.adminAuditLog.count({
        where: {
          actorId: ownerId,
          targetId: serviceId,
          action: 'SERVICE_UPDATED',
        },
      }),
    ).toBe(1);
  });
  it('denies foreign ownership and rejects resource or administrative fields', async () => {
    const current = await db.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    const input = {
      description: 'Changed',
      expectedUpdatedAt: current.updatedAt.toISOString(),
    };
    await expect(
      descriptions.update(otherId, serviceId, input),
    ).rejects.toThrow('Service not found');
    await expect(
      descriptions.update(ownerId, serviceId, {
        ...input,
        memoryMb: 2048,
      } as never),
    ).rejects.toThrow('SERVICE_DESCRIPTION_INVALID');
    await expect(
      descriptions.update(ownerId, serviceId, {
        ...input,
        description: 'x'.repeat(1001),
      }),
    ).rejects.toThrow('SERVICE_DESCRIPTION_INVALID');
    expect(
      (await db.service.findUniqueOrThrow({ where: { id: serviceId } }))
        .description,
    ).toBe(current.description);
  });
  it('serializes concurrent edits and permits clearing the description', async () => {
    const current = await db.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    const edits = await Promise.allSettled(
      ['First', 'Second'].map((description) =>
        descriptions.update(ownerId, serviceId, {
          description,
          expectedUpdatedAt: current.updatedAt.toISOString(),
        }),
      ),
    );
    expect(
      edits.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(edits.filter((result) => result.status === 'rejected')).toHaveLength(
      1,
    );
    const latest = await db.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    expect(
      (
        await descriptions.update(ownerId, serviceId, {
          description: '',
          expectedUpdatedAt: latest.updatedAt.toISOString(),
        })
      ).description,
    ).toBeNull();
  });
});
