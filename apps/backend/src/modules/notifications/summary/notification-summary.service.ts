import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { notificationQueryPolicy } from '../access/notification-query-policy';
import { NotificationRecipientAccessService } from '../access/notification-recipient-access.service';
import {
  canReadAdministrativeNotifications,
  type NotificationSummary,
} from '@shared/types';

@Injectable()
export class NotificationSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly recipientAccess?: NotificationRecipientAccessService,
  ) {}

  async get(
    userId: number,
    permissions: readonly string[] = [],
  ): Promise<NotificationSummary> {
    // The database counts rows, not deduplicated cards or occurrence totals. Service access is
    // checked in the same statement so deleted memberships cannot survive a client-side cache.
    const scope = await this.recipientAccess?.resolve(userId, permissions);
    const rows = await this.prisma.$queryRaw<
      { audience: string; severity: string; isTest: boolean; count: bigint }[]
    >(Prisma.sql`
      SELECT n."audience", n."severity", n."isTest", COUNT(*) AS count
      FROM "Notification" n
      WHERE n."read" = FALSE AND ${notificationQueryPolicy(userId, permissions)}
      AND ${scope?.sql ?? Prisma.sql`TRUE`}
      GROUP BY n."audience", n."severity", n."isTest"
    `);
    const result: NotificationSummary = {
      personal: { unread: 0 },
      administrative: canReadAdministrativeNotifications(permissions)
        ? { unread: 0, criticalUnread: 0, errorUnread: 0, importantUnread: 0 }
        : null,
    };
    for (const row of rows) {
      const count = Number(row.count);
      if (!Number.isSafeInteger(count) || count < 0)
        throw new Error('INVALID_NOTIFICATION_COUNT');
      if (row.audience === 'PERSONAL') result.personal.unread += count;
      else if (result.administrative) {
        result.administrative.unread += count;
        if (row.severity === 'critical' && !row.isTest)
          result.administrative.criticalUnread += count;
        if (row.severity === 'error' && !row.isTest)
          result.administrative.errorUnread += count;
      }
    }
    if (result.administrative)
      result.administrative.importantUnread =
        result.administrative.criticalUnread +
        result.administrative.errorUnread;
    return result;
  }
}
