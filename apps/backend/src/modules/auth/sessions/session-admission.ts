import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import { DEFAULT_CONFIGURATION, upgradeConfiguration } from '@shared/types';

/** Admit the new session and revoke overflow atomically; callers can then invalidate revoked sockets. */
export async function admitSession(
  prisma: PrismaService,
  data: Prisma.SessionUncheckedCreateInput,
  limit: number | null,
  resolveStoredPolicy = false,
  authorize?: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  if (limit === null && !resolveStoredPolicy && !authorize)
    return {
      session: await prisma.session.create({ data }),
      revokedIds: [] as string[],
    };
  return prisma.$transaction(async (tx) => {
    let admittedData = data;
    if (resolveStoredPolicy) {
      // A login cannot use cached limits across a concurrent administrative policy save.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(847201, 8)::text`;
      const row = await tx.systemConfiguration.findUnique({
        where: { section: 'security' },
      });
      const policy = upgradeConfiguration(
        'security',
        row?.value ?? DEFAULT_CONFIGURATION.security,
      );
      limit = policy.maxConcurrentSessions;
      admittedData = {
        ...data,
        expiresAt: new Date(
          Date.now() + policy.absoluteLifetimeHours * 3600000,
        ),
      };
    }
    await authorize?.(tx);
    if (limit === null)
      return {
        session: await tx.session.create({ data: admittedData }),
        revokedIds: [] as string[],
      };
    // Serialize admissions per account, including concurrent MFA completions.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${data.userId} FOR UPDATE`;
    const existing = await tx.session.findMany({
      where: {
        userId: data.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    // Reserve one slot for this login and retain the newest existing sessions up to the configured limit.
    const revokedIds = existing
      .slice(Math.max(0, limit - 1))
      .map((row) => row.id);
    if (revokedIds.length)
      await tx.session.updateMany({
        where: { id: { in: revokedIds }, userId: data.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    return {
      session: await tx.session.create({ data: admittedData }),
      revokedIds,
    };
  });
}
