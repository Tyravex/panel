import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { JobsService } from '../jobs.service';

describe('Service job history boundaries', () => {
  const findMany = jest.fn<Promise<unknown[]>, [Record<string, unknown>]>();
  const findFirst = jest.fn();
  const service = new JobsService({
    job: { findMany, findFirst },
  } as unknown as PrismaService);
  beforeEach(() => jest.resetAllMocks());
  it('bounds history and excludes installation payloads and queue internals', async () => {
    findMany.mockResolvedValue([]);
    await expect(service.findAllForUser(7)).resolves.toEqual([]);
    const query = findMany.mock.calls[0][0] as {
      where: unknown;
      take: number;
      select: Record<string, boolean>;
    };
    expect(query.where).toEqual({ userId: 7 });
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
});
