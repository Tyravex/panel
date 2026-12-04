import type { Job, Prisma } from '@prisma/client';

export const jobSummarySelect = {
  id: true,
  type: true,
  status: true,
  progress: true,
  serviceId: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
} satisfies Prisma.JobSelect;

/** Persisted snapshots, transport identifiers and raw errors are never HTTP response fields. */
export function publicServiceJob(job: Partial<Job>) {
  return {
    id: job.id,
    type: job.type,
    status: job.status,
    progress: job.progress,
    serviceId: job.serviceId,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
  };
}
export function userJobServiceScope(userId: number): Prisma.ServiceWhereInput {
  return {
    OR: [
      { userId },
      {
        userId: { not: null },
        members: {
          some: {
            userId,
            permissions: { has: 'service:view' },
            user: { isActive: true },
          },
        },
      },
    ],
  };
}
