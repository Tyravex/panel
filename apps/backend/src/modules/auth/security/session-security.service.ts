import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class SessionSecurityService {
  constructor(private readonly prisma: PrismaService) {}
  async list(userId: number, currentId: string) {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        lastActivityAt: true,
        expiresAt: true,
        mfaVerifiedAt: true,
      },
      orderBy: { lastActivityAt: 'desc' },
      take: 51,
    });
    return {
      items: rows
        .slice(0, 50)
        .map((row) => ({ ...row, current: row.id === currentId })),
      hasMore: rows.length > 50,
    };
  }
  async revoke(userId: number, id: string, currentId: string) {
    if (id === currentId)
      throw new BadRequestException('USE_LOGOUT_FOR_CURRENT_SESSION');
    const changed = await this.prisma.$transaction(async (tx) => {
      const result = await tx.session.updateMany({
        where: { id, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (!result.count) throw new NotFoundException('SESSION_NOT_FOUND');
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_SESSION_REVOKED',
          targetType: 'USER',
          targetId: String(userId),
          metadata: { sessionId: id },
        },
      });
      return result;
    });
    return { revoked: changed.count };
  }
  async revokeOthers(userId: number, currentId: string) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.session.updateMany({
        where: { userId, id: { not: currentId }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (changed.count)
        await tx.adminAuditLog.create({
          data: {
            actorId: userId,
            action: 'ACCOUNT_SESSIONS_REVOKED',
            targetType: 'USER',
            targetId: String(userId),
            metadata: { count: changed.count },
          },
        });
      return { revoked: changed.count };
    });
  }
}
