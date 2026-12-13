import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

/** Authentication is followed by a current database membership check, never a client role claim. */
@Injectable()
export class SetupOnboardingOwnerGuard implements CanActivate {
  constructor(private readonly db: PrismaService) {}
  async assertOwner(userId: number) {
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !(await this.db.user.findFirst({
        where: {
          id: userId,
          isActive: true,
          roles: { some: { role: { name: 'Owner' } } },
        },
        select: { id: true },
      }))
    )
      throw new ForbiddenException('SETUP_ONBOARDING_OWNER_REQUIRED');
  }
  async canActivate(context: ExecutionContext) {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: { id?: number } }>();
    await this.assertOwner(request.user?.id ?? 0);
    return true;
  }
}
