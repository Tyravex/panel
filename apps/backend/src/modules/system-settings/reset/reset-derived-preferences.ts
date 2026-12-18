import type { Prisma } from '@prisma/client';

/** Execute after the safety backup and table locks, in the same transaction as the reset. */
export async function removeResetDerivedPreferences(
  tx: Pick<Prisma.TransactionClient, 'notificationPreference'>,
  retained: ReadonlySet<string>,
  keepOtherAccounts: boolean,
  actorId: number,
) {
  if (!retained.has('NotificationPreference')) return;
  const removed: Prisma.NotificationPreferenceWhereInput[] = [];
  if (!retained.has('Service')) removed.push({ serviceId: { not: null } });
  if (!keepOtherAccounts) removed.push({ userId: { not: actorId } });
  if (removed.length)
    await tx.notificationPreference.deleteMany({ where: { OR: removed } });
}
