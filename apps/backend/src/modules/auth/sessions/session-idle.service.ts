import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { assertSessionActive, enforceSessionIdle } from './session-idle.policy';
@Injectable()
export class SessionIdleService {
  constructor(private readonly prisma: PrismaService) {}
  async read(userId: number, id: string) {
    const [user, session] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { sessionIdleMinutes: true },
      }),
      this.prisma.session.findFirst({
        where: { id, userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { lastActivityAt: true, expiresAt: true },
      }),
    ]);
    if (!session) throw new UnauthorizedException();
    await enforceSessionIdle(
      this.prisma,
      session,
      user.sessionIdleMinutes,
      id,
      userId,
    );
    return {
      minutes: user.sessionIdleMinutes,
      lastActivityAt: session.lastActivityAt,
      expiresAt: session.expiresAt,
      serverTime: new Date(),
    };
  }
  async save(userId: number, id: string, raw: unknown) {
    const input = raw as Record<string, unknown>;
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).length !== 1 ||
      !('minutes' in input) ||
      ![null, 15, 30, 60, 240].includes(input.minutes as number | null)
    )
      throw new BadRequestException('INVALID_IDLE_TIMEOUT');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${userId} FOR UPDATE`;
      const previous = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { sessionIdleMinutes: true },
      });
      const now = new Date();
      const changed = await tx.session.updateMany({
        where: {
          id,
          userId,
          revokedAt: null,
          expiresAt: { gt: now },
          ...(previous.sessionIdleMinutes
            ? {
                lastActivityAt: {
                  gt: new Date(
                    now.getTime() - previous.sessionIdleMinutes * 60000,
                  ),
                },
              }
            : {}),
        },
        data: { lastActivityAt: now },
      });
      if (!changed.count) throw new UnauthorizedException();
      const limits = [previous.sessionIdleMinutes, input.minutes].filter(
        (value): value is number => typeof value === 'number',
      );
      if (limits.length)
        await tx.session.updateMany({
          where: {
            id: { not: id },
            userId,
            revokedAt: null,
            lastActivityAt: {
              lte: new Date(now.getTime() - Math.min(...limits) * 60000),
            },
          },
          data: { revokedAt: now },
        });
      await tx.user.update({
        where: { id: userId },
        data: { sessionIdleMinutes: input.minutes as number | null },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'SESSION_IDLE_TIMEOUT_UPDATED',
          targetType: 'USER',
          targetId: String(userId),
          metadata: { minutes: input.minutes as number | null },
        },
      });
    });
    return this.read(userId, id);
  }
  async activity(userId: number, id: string) {
    const policy = await this.read(userId, id);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${userId} FOR SHARE`;
      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { sessionIdleMinutes: true },
      });
      const now = new Date();
      const changed = await tx.session.updateMany({
        where: {
          id,
          userId,
          revokedAt: null,
          expiresAt: { gt: now },
          ...(user.sessionIdleMinutes
            ? {
                lastActivityAt: {
                  gt: new Date(now.getTime() - user.sessionIdleMinutes * 60000),
                },
              }
            : {}),
        },
        data: { lastActivityAt: now },
      });
      if (!changed.count)
        throw new UnauthorizedException('SESSION_IDLE_EXPIRED');
      return {
        ...policy,
        minutes: user.sessionIdleMinutes,
        lastActivityAt: now,
        serverTime: now,
      };
    });
  }
}
