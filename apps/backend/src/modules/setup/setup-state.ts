import type { Prisma } from '@prisma/client';

export const SETUP_LOCK = 847209;

/** Existing installations can never become fresh merely by losing their Owner. */
export async function isFreshInstallation(
  tx: Prisma.TransactionClient,
): Promise<boolean> {
  const [marker, users, services, nodes, initialized] = await Promise.all([
    tx.panelInstallation.findUnique({ where: { id: 1 }, select: { id: true } }),
    tx.user.count(),
    tx.service.count(),
    tx.node.count(),
    tx.panelSetting.findUnique({
      where: { key: 'rbac:default_roles_initialized:v2' },
      select: { booleanValue: true },
    }),
  ]);
  return (
    !marker &&
    !initialized?.booleanValue &&
    users === 0 &&
    services === 0 &&
    nodes === 0
  );
}
