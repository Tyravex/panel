import { ConflictException, Injectable } from '@nestjs/common';
import { AUDIT_EXPORT_LIMIT, type AuditFilters } from '@shared/types';
import { PrismaService } from '../../prisma/prisma.service';
import { parseAuditQuery } from './query/audit-query';
import {
  auditSelect,
  auditExportSelect,
  presentAudit,
} from './presentation/audit-presenter';
import { auditCsv } from './export/audit-csv';

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    input: AuditFilters | string = {},
    rawAction?: string,
    rawActorId?: string,
  ) {
    const query =
      typeof input === 'string'
        ? {
            page: input,
            ...(rawAction ? { action: rawAction } : {}),
            ...(rawActorId !== undefined ? { actorId: rawActorId } : {}),
          }
        : input;
    const { page, limit, where } = parseAuditQuery(query);
    const [total, items] = await this.prisma.$transaction([
      this.prisma.adminAuditLog.count({ where }),
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: auditSelect,
      }),
    ]);
    return {
      items: items.map(presentAudit),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async export(query: AuditFilters) {
    const { where } = parseAuditQuery(query);
    const items = await this.prisma.adminAuditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: AUDIT_EXPORT_LIMIT + 1,
      select: auditExportSelect,
    });
    if (items.length > AUDIT_EXPORT_LIMIT)
      throw new ConflictException('AUDIT_EXPORT_LIMIT_EXCEEDED');
    return auditCsv(items.map(presentAudit));
  }
}
