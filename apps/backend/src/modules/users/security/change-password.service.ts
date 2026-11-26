import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import { validatePasswordChange } from './change-password.input';

@Injectable()
export class ChangePasswordService {
  constructor(private readonly prisma: PrismaService) {}

  async change(userId: number, raw: unknown) {
    const input = validatePasswordChange(raw);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true, isActive: true },
    });
    if (!user?.isActive) throw new UnauthorizedException();
    if (!(await bcrypt.compare(input.currentPassword, user.password)))
      throw new BadRequestException('CURRENT_PASSWORD_INCORRECT');
    if (await bcrypt.compare(input.newPassword, user.password))
      throw new BadRequestException('PASSWORD_UNCHANGED');
    const password = await bcrypt.hash(input.newPassword, 12);
    await this.prisma.$transaction(async (tx) => {
      // Compare-and-swap prevents two concurrent changes using the same old password.
      const updated = await tx.user.updateMany({
        where: { id: userId, isActive: true, password: user.password },
        data: { password },
      });
      if (updated.count !== 1)
        throw new ConflictException('PASSWORD_CHANGED_CONCURRENTLY');
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.authenticationChallenge.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_PASSWORD_CHANGED',
          targetType: 'USER',
          targetId: String(userId),
        },
      });
    });
    return { success: true };
  }
}
