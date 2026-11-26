import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { enforceSessionIdle } from './session-idle.policy';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { effectiveIdleMinutes } from '@shared/types';
@Injectable()
export class SessionIdleService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configuration?: ConfigurationRepository,
  ) {}
  async read(userId: number, id: string) {
    const [user, session] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { sessionIdleMinutes: true },
      }),
      this.prisma.session.findFirst({
        where: { id, userId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { lastActivityAt: true, expiresAt: true, createdAt: true },
      }),
    ]);
    if (!session) throw new UnauthorizedException();
    const policy = this.configuration
      ? (await this.configuration.read('security')).value
      : null;
    const maximumMinutes = policy?.maxIdleMinutes ?? null;
    const minutes = effectiveIdleMinutes(
      user.sessionIdleMinutes,
      maximumMinutes,
    );
    await enforceSessionIdle(
      this.prisma,
      session,
      minutes,
      id,
      userId,
      policy?.absoluteLifetimeHours,
    );
    return {
      minutes,
      ...(this.configuration ? { maximumMinutes } : {}),
      lastActivityAt: session.lastActivityAt,
      expiresAt: policy
        ? new Date(
            Math.min(
              session.expiresAt.getTime(),
              session.createdAt.getTime() +
                policy.absoluteLifetimeHours * 3600000,
            ),
          )
        : session.expiresAt,
      serverTime: new Date(),
    };
  }
  async save(userId: number, id: string, raw: unknown) {
    const maximum = this.configuration
      ? (await this.configuration.read('security')).value.maxIdleMinutes
      : null;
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
      const previousMinutes = effectiveIdleMinutes(
        previous.sessionIdleMinutes,
        maximum,
      );
      const changed = await tx.session.updateMany({
        where: {
          id,
          userId,
          revokedAt: null,
          expiresAt: { gt: now },
          ...(previousMinutes
            ? {
                lastActivityAt: {
                  gt: new Date(now.getTime() - previousMinutes * 60000),
                },
              }
            : {}),
        },
        data: { lastActivityAt: now },
      });
      if (!changed.count) throw new UnauthorizedException();
      const limits = [
        previous.sessionIdleMinutes,
        input.minutes,
        maximum,
      ].filter((value): value is number => typeof value === 'number');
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
      const minutes = effectiveIdleMinutes(
        user.sessionIdleMinutes,
        policy.maximumMinutes,
      );
      const changed = await tx.session.updateMany({
        where: {
          id,
          userId,
          revokedAt: null,
          expiresAt: { gt: now },
          ...(minutes
            ? {
                lastActivityAt: {
                  gt: new Date(now.getTime() - minutes * 60000),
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
        minutes,
        lastActivityAt: now,
        serverTime: now,
      };
    });
  }
}
