import { UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  DEFAULT_CONFIGURATION,
  effectiveIdleMinutes,
  upgradeConfiguration,
} from '@shared/types';
import { assertSessionActive } from '../sessions/session-idle.policy';
/** A callback cannot revive an expired, idle, revoked or disabled account's linking session. */
export async function assertMethodSession(
  tx: Prisma.TransactionClient,
  userId: number,
  sessionId: string,
) {
  const session = await tx.session.findFirst({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { user: { select: { isActive: true, sessionIdleMinutes: true } } },
  });
  if (!session?.user.isActive)
    throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
  const row = await tx.systemConfiguration.findUnique({
    where: { section: 'security' },
  });
  const policy = upgradeConfiguration(
    'security',
    row?.value ?? DEFAULT_CONFIGURATION.security,
  );
  assertSessionActive(
    session,
    effectiveIdleMinutes(
      session.user.sessionIdleMinutes,
      policy.maxIdleMinutes,
    ),
    Date.now(),
    policy.absoluteLifetimeHours,
  );
}
