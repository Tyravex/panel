import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsService } from '@/modules/notifications/notifications.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { ServiceJobsService } from '../service-jobs.service';

describe('sanitized service installation history', () => {
  const prisma = {
    serviceMember: { findUnique: jest.fn() },
    service: { findUnique: jest.fn(), findFirst: jest.fn() },
    job: { findMany: jest.fn() },
  };
  const jobs = new ServiceJobsService(
    prisma as unknown as PrismaService,
    {} as NotificationsService,
    {} as NotificationsGateway,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.service.findUnique.mockResolvedValue({ id: 'service-1', userId: 7 });
    prisma.serviceMember.findUnique.mockResolvedValue(null);
    prisma.service.findFirst.mockResolvedValue({ id: 'service-1' });
  });
  it('returns only recognized public codes and never raw error messages', async () => {
    prisma.job.findMany.mockResolvedValue([
      { id: 'job-1', errorMessage: 'SERVICE_INSTALL_VOLUME_NOT_EMPTY' },
      { id: 'job-2', errorMessage: 'password=private' },
    ]);
    expect(await jobs.getOwnerHistory(7, 'service-1')).toEqual([
      { id: 'job-1', errorCode: 'SERVICE_INSTALL_VOLUME_NOT_EMPTY' },
      { id: 'job-2', errorCode: null },
    ]);
    expect(prisma.service.findFirst).toHaveBeenCalledWith({
      where: { id: 'service-1' },
      select: { id: true },
    });
    expect(prisma.job.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { serviceId: 'service-1' }, take: 20 }),
    );
  });
  it('does not read a missing or foreign service history', async () => {
    prisma.service.findFirst.mockResolvedValue(null);
    await expect(jobs.getOwnerHistory(8, 'service-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.job.findMany).not.toHaveBeenCalled();
  });
});
