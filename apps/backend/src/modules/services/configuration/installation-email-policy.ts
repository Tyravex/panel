import type { Prisma } from '@prisma/client';

export async function installationEmailMissing(
  db: Pick<Prisma.TransactionClient, 'user' | 'job'>,
  service: { id: string; userId: number | null; installStatus: string },
) {
  if (!service.userId || service.installStatus === 'INSTALLED') return false;
  if (
    await db.job.findFirst({
      where: { serviceId: service.id, type: 'INSTALL', status: 'COMPLETED' },
      select: { id: true },
    })
  )
    return false;
  const owner = await db.user.findUnique({
    where: { id: service.userId },
    select: { emailVerifiedAt: true },
  });
  return !owner?.emailVerifiedAt;
}
