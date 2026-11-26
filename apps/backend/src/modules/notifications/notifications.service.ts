import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma } from '@prisma/client';
import type { NotificationHistoryDto } from './notification-history.dto';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: number, content: string) {
    return this.prisma.notification.create({
      data: {
        content,
        userId,
      },
    });
  }

  async findForUser(userId: number) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async history(userId: number, query: NotificationHistoryDto) {
    const conditions: Prisma.NotificationWhereInput[] = [{ userId }];
    if (query.cursor) conditions.push({ id: { lt: query.cursor } });
    if (query.q?.trim())
      conditions.push({
        content: { contains: query.q.trim(), mode: 'insensitive' },
      });
    if (query.serviceId)
      conditions.push({
        OR: [
          { content: { contains: `"serviceId":"${query.serviceId}"` } },
          { content: { endsWith: `(${query.serviceId}).` } },
          {
            content: `Installation requested for service ${query.serviceId}. Waiting for execution.`,
          },
        ],
      });
    const statuses =
      query.status === 'success'
        ? ['COMPLETED']
        : query.status === 'error'
          ? ['FAILED']
          : query.status === 'warning'
            ? ['SKIPPED', 'UNKNOWN']
            : [];
    const classified: Prisma.NotificationWhereInput[] = [
      'COMPLETED',
      'FAILED',
      'SKIPPED',
      'UNKNOWN',
    ].flatMap((status) => [
      {
        content: {
          startsWith: 'tyravex:schedule:v1:',
          contains: `"status":"${status}"`,
        },
      },
      {
        content: { startsWith: 'Service schedule ', contains: `: ${status} (` },
      },
    ]);
    const systemError: Prisma.NotificationWhereInput = {
      content: {
        startsWith: 'tyravex:system:v1:',
        contains: '"severity":"error"',
      },
    };
    classified.push(systemError);
    if (query.status === 'unread') conditions.push({ read: false });
    if (statuses.length)
      conditions.push({
        OR: [
          ...statuses.flatMap((status) => [
            {
              content: {
                startsWith: 'tyravex:schedule:v1:',
                contains: `"status":"${status}"`,
              },
            },
            {
              content: {
                startsWith: 'Service schedule ',
                contains: `: ${status} (`,
              },
            },
          ]),
          ...(query.status === 'error' ? [systemError] : []),
        ],
      });
    if (query.status === 'info') conditions.push({ NOT: { OR: classified } });
    const limit = query.limit ?? 25;
    const rows = await this.prisma.notification.findMany({
      where: { AND: conditions },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });
    return {
      items: rows.slice(0, limit),
      nextCursor: rows.length > limit ? rows[limit - 1].id : null,
    };
  }

  async markAllAsRead(userId: number) {
    if (!Number.isSafeInteger(userId) || userId <= 0) return { count: 0 };
    const result = await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { count: result.count };
  }

  async markAsRead(id: number, userId: number) {
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Number.isSafeInteger(userId) ||
      userId <= 0
    ) {
      return null;
    }

    const result = await this.prisma.notification.updateMany({
      where: {
        id,
        userId,
      },
      data: {
        read: true,
      },
    });

    return result.count === 1;
  }
}
