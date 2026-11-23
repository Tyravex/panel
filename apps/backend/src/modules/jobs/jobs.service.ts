import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';

const jobSummarySelect = {
  id: true,
  type: true,
  status: true,
  progress: true,
  serviceId: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
} satisfies Prisma.JobSelect;

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  findAllForUser(userId: number) {
    return this.prisma.job.findMany({
      where: { userId },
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
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }
}
