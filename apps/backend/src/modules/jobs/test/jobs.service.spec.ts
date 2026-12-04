import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { JobsService } from '../jobs.service';

describe('Service job history boundaries', () => {
  const findMany = jest.fn<Promise<unknown[]>, [Record<string, unknown>]>();
  const findFirst = jest.fn();
  const serviceFindUnique = jest.fn();
  const memberFindUnique = jest.fn();
  const service = new JobsService({
    job: { findMany, findFirst },
    service: { findUnique: serviceFindUnique },
    serviceMember: { findUnique: memberFindUnique },
  } as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
    serviceFindUnique.mockResolvedValue({ userId: 7 });
    memberFindUnique.mockResolvedValue(null);
  });
  it('bounds history and excludes installation payloads and queue internals', async () => {
    findMany.mockResolvedValue([]);
    await expect(service.findAllForUser(7)).resolves.toEqual([]);
    const query = findMany.mock.calls[0][0] as {
      where: unknown;
      take: number;
      select: Record<string, boolean>;
    };
    expect(query.where).toMatchObject({
      userId: 7,
      service: {
        is: {
          OR: [
            { userId: 7 },
            {
              userId: { not: null },
              members: {
                some: {
                  userId: 7,
                  permissions: { has: 'service:view' },
                  user: { isActive: true },
                },
              },
            },
          ],
        },
      },
    });
    expect(query.take).toBe(100);
    expect(query.select).toMatchObject({ serviceId: true, status: true });
    for (const field of [
      'serverId',
      'installConfig',
      'queueJobId',
      'errorMessage',
    ])
      expect(query.select).not.toHaveProperty(field);
  });
  it('scopes individual history entries to the requester', async () => {
    findFirst.mockResolvedValue({ id: 'job-1', serviceId: 'service-1' });
    await expect(service.findOneForUser(7, 'job-1')).resolves.toMatchObject({
      serviceId: 'service-1',
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'job-1', userId: 7 } }),
    );
  });
  it('does not reveal missing or foreign jobs', async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.findOneForUser(7, 'foreign')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it('does not retain access merely because a former member originally created the job', async () => {
    findFirst.mockResolvedValue({ id: 'job-1', serviceId: 'service-1' });
    serviceFindUnique.mockResolvedValue({ userId: 8 });
    await expect(service.findOneForUser(7, 'job-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    serviceFindUnique.mockResolvedValue({ userId: null });
    await expect(service.findOneForUser(7, 'job-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
