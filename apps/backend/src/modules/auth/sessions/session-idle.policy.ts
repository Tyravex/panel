import { UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
export function assertSessionActive(
  session: { lastActivityAt?: Date; createdAt?: Date },
  minutes: number | null | undefined,
  now = Date.now(),
  absoluteLifetimeHours?: number,
) {
  if (
    absoluteLifetimeHours &&
    (!session.createdAt ||
      now - session.createdAt.getTime() >= absoluteLifetimeHours * 3600000)
  )
    throw new UnauthorizedException('SESSION_LIFETIME_EXPIRED');
  if (
    minutes != null &&
    (!session.lastActivityAt ||
      now - session.lastActivityAt.getTime() >= minutes * 60000)
  )
    throw new UnauthorizedException('SESSION_IDLE_EXPIRED');
}
export async function enforceSessionIdle(
  prisma: Pick<PrismaService, 'session'>,
  session: { lastActivityAt?: Date; createdAt?: Date },
  minutes: number | null | undefined,
  id: string,
  userId: number,
  absoluteLifetimeHours?: number,
) {
  if (absoluteLifetimeHours) {
    // Absolute expiry cannot be renewed by an activity heartbeat.
    assertSessionActive(
      { ...session, lastActivityAt: new Date() },
      null,
      Date.now(),
      absoluteLifetimeHours,
    );
  }
  try {
    assertSessionActive(session, minutes);
  } catch (error) {
    if (minutes != null) {
      const revoked = await prisma.session.updateMany({
        where: {
          id,
          userId,
          revokedAt: null,
          lastActivityAt: { lte: new Date(Date.now() - minutes * 60000) },
        },
        data: { revokedAt: new Date() },
      });
      if (revoked?.count === 0) {
        // A heartbeat may have committed after the initial session read.
        const latest = await prisma.session.findFirst({
          where: { id, userId, revokedAt: null, expiresAt: { gt: new Date() } },
          select: { lastActivityAt: true },
        });
        if (latest) {
          assertSessionActive(latest, minutes);
          return;
        }
      }
    }
    throw error;
  }
}
