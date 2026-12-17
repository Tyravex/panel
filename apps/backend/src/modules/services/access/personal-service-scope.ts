import type { Prisma } from '@prisma/client';

/** Personal lists contain owned services and memberships explicitly granting service:view. */
export function personalServiceScope(userId: number): Prisma.ServiceWhereInput {
  return {
    OR: [
      { userId },
      {
        userId: { not: null },
        members: { some: { userId, permissions: { has: 'service:view' } } },
      },
    ],
  };
}
