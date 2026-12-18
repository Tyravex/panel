import type { Socket } from 'socket.io';
import { assertSessionActive } from '@/modules/auth/sessions/session-idle.policy';
import { effectiveIdleMinutes } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';

/** Socket subscriptions are hints, not grants; reauthorize before every delivery. */
export async function authorizeNotificationSocket(
  prisma: PrismaService,
  configuration: ConfigurationRepository | undefined,
  client: Socket,
  userId: number,
  sessionId: string,
) {
  const session = await prisma.session.findUnique({ where: { id: sessionId } });
  if (
    !session ||
    session.userId !== userId ||
    session.revokedAt !== null ||
    session.expiresAt <= new Date() ||
    !client.connected
  )
    throw new Error('Socket session unavailable');
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      sessionIdleMinutes: true,
      isActive: true,
      roles: {
        select: {
          role: { select: { permissions: { select: { name: true } } } },
        },
      },
    },
  });
  if (!user || user.isActive === false || !client.connected)
    throw new Error('Socket account unavailable');
  const permissions =
    user.roles?.flatMap((membership) =>
      membership.role.permissions.map((permission) => permission.name),
    ) ?? [];
  const policy = configuration
    ? (await configuration.read('security')).value
    : null;
  assertSessionActive(
    session,
    effectiveIdleMinutes(user.sessionIdleMinutes, policy?.maxIdleMinutes),
    Date.now(),
    policy?.absoluteLifetimeHours,
  );
  if (
    policy?.requireAdminMfa &&
    permissions.length &&
    !session.mfaVerifiedAt &&
    policy.mfaRequiredSince &&
    Date.now() >=
      Date.parse(policy.mfaRequiredSince) + policy.mfaGraceHours * 3600000
  )
    throw new Error('Socket MFA setup required');
  return permissions;
}
