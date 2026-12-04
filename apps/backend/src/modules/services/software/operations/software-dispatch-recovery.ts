import type { PrismaService } from '@/prisma/prisma.service';

/** A request still in SENT cannot have received the private plan from deliver(). */
export async function failUnclaimedSoftware(
  db: PrismaService,
  requestId?: string,
) {
  if (!db.serviceSoftwareOperation || !db.$queryRaw) return;
  const ready = await db.$queryRaw<
    Array<{ ready: boolean }>
  >`SELECT to_regclass('public."ServiceSoftwareOperation"') IS NOT NULL AS ready`;
  if (!ready[0]?.ready) return;
  const pending = await db.serviceWorkspaceOperation.findMany({
    where: {
      operation: 'software.apply',
      status: 'SENT',
      ...(requestId ? { id: requestId } : {}),
    },
    select: { id: true, serviceId: true },
  });
  for (const row of pending)
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${row.serviceId} FOR UPDATE`;
      const changed = await tx.serviceWorkspaceOperation.updateMany({
        where: { id: row.id, status: 'SENT' },
        data: { status: 'FAILED', finishedAt: new Date() },
      });
      if (changed.count)
        await tx.serviceSoftwareOperation.updateMany({
          where: {
            workspaceRequestId: row.id,
            serviceId: row.serviceId,
            status: { in: ['EXECUTING', 'UNKNOWN'] },
          },
          data: {
            status: 'FAILED',
            phase: 'FAILED',
            progress: 0,
            errorCode: 'SOFTWARE_NOT_DISPATCHED',
            finishedAt: new Date(),
          },
        });
    });
}
