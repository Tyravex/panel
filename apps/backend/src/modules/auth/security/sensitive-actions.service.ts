import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { verify } from 'jsonwebtoken';
import type { Request } from 'express';
import { PrismaService } from '@/prisma/prisma.service';
import { RegistrationRateLimitStore } from '../registration-rate-limit.store';

export function authenticatedSessionId(
  request: Pick<Request, 'cookies' | 'headers'>,
  userId: number,
): string {
  const token: unknown =
    request.cookies?.access_token ??
    request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (typeof token !== 'string' || !process.env.JWT_SECRET)
    throw new UnauthorizedException();
  try {
    const payload = verify(token, process.env.JWT_SECRET);
    if (
      typeof payload === 'string' ||
      payload.tokenType !== 'access' ||
      Number(payload.sub) !== userId ||
      typeof payload.sid !== 'string'
    )
      throw new Error('Invalid session');
    return payload.sid;
  } catch {
    throw new UnauthorizedException();
  }
}
@Injectable()
export class SensitiveActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: RegistrationRateLimitStore,
  ) {}
  async verifyPassword(userId: number, password: unknown) {
    const limit = await this.limits.consumeBucket(
      'sensitive-action',
      String(userId),
      10,
      900,
    );
    if (!limit.allowed)
      throw new BadRequestException('PASSWORD_CONFIRMATION_RATE_LIMITED');
    if (typeof password !== 'string' || !password || password.length > 128)
      throw new BadRequestException('PASSWORD_CONFIRMATION_REQUIRED');
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { password: true, isActive: true },
    });
    if (!user?.isActive || !(await bcrypt.compare(password, user.password)))
      throw new BadRequestException('PASSWORD_CONFIRMATION_INCORRECT');
  }
}
