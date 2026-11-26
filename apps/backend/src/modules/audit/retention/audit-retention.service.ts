import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { AUDIT_RETENTION_DAYS } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class AuditRetentionService {
  constructor(private readonly prisma: PrismaService) {}
  async read() {
    const row = await this.prisma.auditSettings.findUnique({
      where: { id: 1 },
    });
    return {
      retentionDays: row?.retentionDays ?? null,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  }
  async save(body: unknown, actorId: number) {
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new BadRequestException('INVALID_AUDIT_RETENTION');
    const data = body as Record<string, unknown>;
    if (
      Object.keys(data).some(
        (key) => !['retentionDays', 'expectedUpdatedAt'].includes(key),
      ) ||
      !Object.prototype.hasOwnProperty.call(data, 'expectedUpdatedAt') ||
      (data.retentionDays !== null &&
        !AUDIT_RETENTION_DAYS.includes(data.retentionDays as 30))
    )
      throw new BadRequestException('INVALID_AUDIT_RETENTION');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 7)::text`;
      const previous = await tx.auditSettings.findUnique({ where: { id: 1 } });
      if (
        (previous?.updatedAt.toISOString() ?? null) !== data.expectedUpdatedAt
      )
        throw new ConflictException('AUDIT_SETTINGS_CONFLICT');
      if (previous && previous.retentionDays === data.retentionDays)
        return this.present(previous);
      const updatedAt = new Date(
        Math.max(Date.now(), (previous?.updatedAt.getTime() ?? 0) + 1),
      );
      const retentionDays = data.retentionDays as number | null;
      const row = await tx.auditSettings.upsert({
        where: { id: 1 },
        create: { id: 1, retentionDays, updatedAt },
        update: { retentionDays, updatedAt },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'AUDIT_RETENTION_UPDATED',
          targetType: 'PANEL_SETTING',
          targetId: 'audit-retention',
          metadata: {
            previous: { retentionDays: previous?.retentionDays ?? null },
            next: { retentionDays },
          },
        },
      });
      return this.present(row);
    });
  }
  private present(row: { retentionDays: number | null; updatedAt: Date }) {
    return {
      retentionDays: row.retentionDays,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  async expireBatch(now = new Date()) {
    return this.prisma.$transaction(async (tx) => {
      // Coordinate settings writes and expiry across all panel instances.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 7)::text`;
      const settings = await tx.auditSettings.findUnique({ where: { id: 1 } });
      if (!settings?.retentionDays) return 0;
      const cutoff = new Date(
        now.getTime() - settings.retentionDays * 86400000,
      );
      const rows = await tx.adminAuditLog.findMany({
        where: { createdAt: { lt: cutoff } },
        select: { id: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 1000,
      });
      if (!rows.length) return 0;
      const result = await tx.adminAuditLog.deleteMany({
        where: {
          id: { in: rows.map((row) => row.id) },
          createdAt: { lt: cutoff },
        },
      });
      return result.count;
    });
  }
}
