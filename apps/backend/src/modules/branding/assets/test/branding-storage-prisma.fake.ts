import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';

/** Model the shared advisory lock without connecting filesystem tests to a database. */
export function brandingStoragePrismaFake() {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    panelBrandingSettings: { findUnique: jest.fn().mockResolvedValue(null) },
    panelBrandingHistory: { findMany: jest.fn().mockResolvedValue([]) },
    adminAuditLog: {
      create: jest
        .fn<
          Promise<object>,
          [
            {
              data: {
                actorId: number;
                action: string;
                targetType: string;
                targetId: string;
                metadata: Record<string, string | number>;
              };
            },
          ]
        >()
        .mockResolvedValue({}),
    },
  };
  let tail = Promise.resolve();
  const transaction = jest.fn(
    async (callback: (value: Prisma.TransactionClient) => Promise<unknown>) => {
      const previous = tail;
      let release!: () => void;
      tail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await callback(tx as unknown as Prisma.TransactionClient);
      } finally {
        release();
      }
    },
  );
  return {
    tx,
    transaction,
    prisma: { $transaction: transaction } as unknown as PrismaService,
  };
}
