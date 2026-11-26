import { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';

export async function cleanOperationHistory(
  prisma: PrismaService,
  days: number,
) {
  if (days < 7) return;
  // Keep live backup descriptors and active work; audit records have separate retention.
  await prisma.$executeRaw(Prisma.sql`
    DELETE FROM "SystemTask" WHERE "id" IN (
      SELECT "id" FROM "SystemTask"
      WHERE "status" IN ('SUCCEEDED', 'FAILED') AND "finishedAt" < ${new Date(Date.now() - days * 86400000)}
      AND ("kind" <> 'PANEL_BACKUP' OR "status" = 'FAILED' OR "result"->>'deleted' = 'true')
      ORDER BY "finishedAt", "id" LIMIT 500
    )`);
}
