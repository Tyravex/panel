import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

/** Deferred work cannot rely on the JWT or the role snapshot used when it was prepared. */
export async function assertDeferredServiceActor(
  db: Pick<Prisma.TransactionClient, 'user'>,
  actorId: number,
  administrativeRequired: readonly string[] = [],
) {
  const active = await db.user.findFirst({
    where: {
      id: actorId,
      isActive: true,
      ...(administrativeRequired.length
        ? {
            AND: administrativeRequired.map((name) => ({
              roles: { some: { role: { permissions: { some: { name } } } } },
            })),
          }
        : {}),
    },
    select: { id: true },
  });
  if (!active) throw new ForbiddenException('SERVICE_ACTOR_ACCESS_REVOKED');
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Mirrors the existing admin controllers and the additional Minecraft/software checks. */
export function administrativeWorkspacePermissions(
  operation: string,
  args: Record<string, unknown> = {},
): string[] {
  if (operation === 'software.detect')
    return [
      args.force === true ? 'service:software:manage:any' : 'service:read:any',
    ];
  if (operation === 'software.apply')
    return [
      'service:software:manage:any',
      ...(record(record(args.plan).input).action === 'RESET'
        ? ['service:software:reset:any']
        : []),
    ];
  if (operation.startsWith('minecraft.')) {
    if (/\.(?:read|status)$/.test(operation)) return ['service:read:any'];
    const rawAction = record(args.tool).action;
    const action = typeof rawAction === 'string' ? rawAction : '';
    const required =
      operation === 'minecraft.extensions.apply'
        ? 'service:minecraft:extensions:any'
        : operation === 'minecraft.world.delete'
          ? 'service:minecraft:worlds:delete:any'
          : operation !== 'minecraft.player.action'
            ? 'service:manage:any'
            : action === 'teleport'
              ? 'service:minecraft:teleport:any'
              : ['gamemode', 'heal', 'feed'].includes(action)
                ? 'service:minecraft:gameplay:any'
                : action === 'give'
                  ? 'service:minecraft:give:any'
                  : ['op', 'deop'].includes(action)
                    ? 'service:minecraft:op:any'
                    : 'service:minecraft:moderate:any';
    return ['service:read:any', required];
  }
  return ['service:manage:any'];
}
