import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { Prisma } from '@prisma/client';
const groups = {
  login: [
    'ACCOUNT_LOGIN',
    'ACCOUNT_SESSION_REVOKED',
    'ACCOUNT_SESSIONS_REVOKED',
  ],
  security: [
    'ACCOUNT_PASSWORD_CHANGED',
    'ACCOUNT_PASSKEY_ADDED',
    'ACCOUNT_IDENTITY_LINKED',
    'ACCOUNT_LOGIN_METHOD_REMOVED',
    'ACCOUNT_PASSWORD_RESET',
    'ACCOUNT_EMAIL_VERIFIED',
    'ACCOUNT_EMAIL_CHANGE_REQUESTED',
    'ACCOUNT_EMAIL_CHANGED',
    'ACCOUNT_EMAIL_CHANGE_CANCELLED',
    'ACCOUNT_MFA_ENABLED',
    'ACCOUNT_MFA_DISABLED',
    'ACCOUNT_MFA_RECOVERY_REGENERATED',
  ],
  credentials: [
    'ACCOUNT_API_KEY_CREATED',
    'ACCOUNT_API_KEY_REVOKED',
    'ACCOUNT_SSH_KEY_CREATED',
    'ACCOUNT_SSH_KEY_REVOKED',
  ],
};
export function activityQuery(actor: number, query: Record<string, unknown>) {
  const days =
    query.days === undefined || query.days === '' ? 30 : Number(query.days);
  const page = query.page === undefined ? 1 : Number(query.page);
  const group = query.group ?? 'all';
  if (
    ![0, 7, 30, 90].includes(days) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 1000 ||
    typeof group !== 'string' ||
    (group !== 'all' && !Object.prototype.hasOwnProperty.call(groups, group))
  )
    throw new BadRequestException('ACCOUNT_ACTIVITY_FILTER_INVALID');
  const where: Prisma.AdminAuditLogWhereInput = {
    actorId: actor,
    action: {
      in:
        group === 'all'
          ? Object.values(groups).flat()
          : groups[group as keyof typeof groups],
    },
    ...(days
      ? { createdAt: { gte: new Date(Date.now() - days * 86400000) } }
      : {}),
  };
  return { where, skip: (page - 1) * 25 };
}
@Injectable()
export class AccountActivityService {
  constructor(private readonly prisma: PrismaService) {}
  async list(actor: number, query: Record<string, unknown>) {
    const { where, skip } = activityQuery(actor, query);
    const items = await this.prisma.adminAuditLog.findMany({
      where,
      skip,
      take: 26,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, action: true, createdAt: true, metadata: true },
    });
    return {
      hasMore: items.length > 25,
      items: items.slice(0, 25).map((row) => {
        const meta =
          row.metadata &&
          typeof row.metadata === 'object' &&
          !Array.isArray(row.metadata)
            ? row.metadata
            : {};
        // Only explicit device fields leave the audit module; plugin and action metadata stay private.
        return {
          id: row.id,
          action: row.action,
          createdAt: row.createdAt.toISOString(),
          ipAddress:
            typeof meta.ipAddress === 'string'
              ? meta.ipAddress.slice(0, 64)
              : null,
          userAgent:
            typeof meta.userAgent === 'string'
              ? meta.userAgent.slice(0, 256)
              : null,
        };
      }),
    };
  }
}
