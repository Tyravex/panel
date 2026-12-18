import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';

export type SystemTaskKind =
  | 'PANEL_BACKUP'
  | 'BACKUP_VERIFY'
  | 'ACCOUNT_RECOVERY'
  | 'EMAIL_VERIFY'
  | 'MAIL_TEST'
  | 'SYSTEM_ALERT'
  | 'NOTIFICATION_EMAIL';
@Injectable()
export class SystemTaskRepository {
  constructor(private readonly prisma: PrismaService) {}
  /** The unique event/occurrence key prevents duplicate delivery tasks inside concurrent event transactions. */
  async enqueueNotificationEmail(
    tx: Prisma.TransactionClient,
    payload: {
      userId: number;
      notificationId: number;
      occurrences: number;
      deliveryRevision?: number;
    },
  ) {
    const id = randomUUID();
    const deliveryKey =
      payload.deliveryRevision === undefined
        ? `notification-email:${payload.notificationId}:${payload.occurrences}`
        : `notification-email:${payload.notificationId}:delivery:${payload.deliveryRevision}`;
    return tx.systemTask.upsert({
      where: {
        dedupeKey: deliveryKey,
      },
      create: {
        id,
        kind: 'NOTIFICATION_EMAIL',
        actorId: payload.userId,
        dedupeKey: deliveryKey,
        encryptedPayload: encryptSecuritySecret(
          JSON.stringify(payload),
          `system-task:${id}`,
        ),
      },
      update: {},
      select: { id: true, status: true },
    });
  }
  /** Queue account verification atomically with the account change it belongs to. */
  enqueueAccountMail(
    tx: Prisma.TransactionClient,
    payload: Record<string, unknown>,
    actorId: number,
  ) {
    const id = randomUUID();
    return tx.systemTask.create({
      data: {
        id,
        kind: 'EMAIL_VERIFY',
        actorId,
        encryptedPayload: encryptSecuritySecret(
          JSON.stringify(payload),
          `system-task:${id}`,
        ),
      },
      select: { id: true, status: true },
    });
  }
  async enqueue(
    kind: SystemTaskKind,
    payload: Record<string, unknown>,
    options: {
      encrypted?: boolean;
      dedupeKey?: string;
      actor?: { id: number; username: string };
    } = {},
  ) {
    const id = randomUUID();
    try {
      const task = await this.prisma.$transaction(async (tx) => {
        if (kind === 'PANEL_BACKUP') {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(847203, 1)::text`;
          if (options.dedupeKey) {
            const existing = await tx.systemTask.findUnique({
              where: { dedupeKey: options.dedupeKey },
              select: { id: true, status: true },
            });
            if (existing) return existing;
          }
          if (
            await tx.systemTask.count({
              where: { kind, status: { in: ['PENDING', 'RUNNING'] } },
            })
          )
            throw new BadRequestException('BACKUP_ALREADY_ACTIVE');
        }
        return tx.systemTask.create({
          data: {
            id,
            kind,
            ...(options.encrypted
              ? {
                  encryptedPayload: encryptSecuritySecret(
                    JSON.stringify(payload),
                    `system-task:${id}`,
                  ),
                }
              : { payload: payload as Prisma.InputJsonObject }),
            dedupeKey: options.dedupeKey,
            actorId: options.actor?.id,
            actorName: options.actor?.username.slice(0, 100),
          },
          select: { id: true, status: true },
        });
      });
      return task;
    } catch (error) {
      if (
        options.dedupeKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return this.prisma.systemTask.findUniqueOrThrow({
          where: { dedupeKey: options.dedupeKey },
          select: { id: true, status: true },
        });
      throw error;
    }
  }
}
