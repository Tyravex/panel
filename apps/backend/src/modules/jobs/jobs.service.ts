import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../services/access/service-access.service';
import { jobSummarySelect, userJobServiceScope } from './job-public-projection';

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  findAllForUser(userId: number) {
    return this.prisma.job.findMany({
      where: { userId, service: { is: userJobServiceScope(userId) } },
      select: jobSummarySelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
  }

  async findOneForUser(userId: number, jobId: string) {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, userId },
      select: jobSummarySelect,
    });
    if (!job?.serviceId) throw new NotFoundException('Job not found');
    await resolveServiceAccess(
      this.prisma,
      userId,
      job.serviceId,
      'service:view',
    );
    return job;
  }
}
