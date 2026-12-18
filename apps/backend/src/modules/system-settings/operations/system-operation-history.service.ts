import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SYSTEM_OPERATION_KINDS,
  SYSTEM_OPERATIONS_PAGE_SIZE,
  type SystemOperationHistory,
  type SystemOperationKind,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { SystemOperationHistoryDto } from './system-operation-history.dto';
import {
  systemOperationSummarySelect,
  toSystemOperationSummary,
} from './system-operation-summary';

const READ_PERMISSIONS: Record<SystemOperationKind, string> = {
  PANEL_BACKUP: 'backup:read',
  BACKUP_VERIFY: 'backup:read',
  ACCOUNT_RECOVERY: 'mail:read',
  EMAIL_VERIFY: 'mail:read',
  MAIL_TEST: 'mail:read',
  NOTIFICATION_EMAIL: 'mail:read',
  SYSTEM_ALERT: 'system:read',
};
@Injectable()
export class SystemOperationHistoryService {
  constructor(private readonly prisma: PrismaService) {}
  async list(
    permissions: readonly string[],
    query: SystemOperationHistoryDto,
  ): Promise<SystemOperationHistory> {
    const allowedKinds = SYSTEM_OPERATION_KINDS.filter((kind) =>
      permissions.includes(READ_PERMISSIONS[kind]),
    );
    if (
      !allowedKinds.length ||
      (query.kind && query.kind !== 'all' && !allowedKinds.includes(query.kind))
    )
      throw new ForbiddenException();
    const page = query.page ?? 1;
    const where: Prisma.SystemTaskWhereInput = {
      kind: {
        in: query.kind && query.kind !== 'all' ? [query.kind] : allowedKinds,
      },
      status:
        query.status && query.status !== 'all'
          ? query.status
          : { in: ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED'] },
    };
    // Both queries share a snapshot, so pagination totals cannot include a different permission scope or batch.
    const [total, rows] = await this.prisma.$transaction(
      [
        this.prisma.systemTask.count({ where }),
        this.prisma.systemTask.findMany({
          where,
          // Legacy backup classification may live in the payload; the response projection never returns it.
          select: { ...systemOperationSummarySelect, payload: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * SYSTEM_OPERATIONS_PAGE_SIZE,
          take: SYSTEM_OPERATIONS_PAGE_SIZE,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: rows.map(toSystemOperationSummary),
      page,
      pageSize: SYSTEM_OPERATIONS_PAGE_SIZE,
      total,
      totalPages: Math.max(1, Math.ceil(total / SYSTEM_OPERATIONS_PAGE_SIZE)),
      allowedKinds,
    };
  }
}
