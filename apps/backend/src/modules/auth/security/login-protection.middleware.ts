import {
  HttpException,
  Injectable,
  Optional,
  type NestMiddleware,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { Request, Response, NextFunction } from 'express';
import { RegistrationRateLimitStore } from '../registration-rate-limit.store';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';

@Injectable()
export class LoginProtectionMiddleware implements NestMiddleware {
  constructor(
    private readonly store: RegistrationRateLimitStore,
    private readonly configuration: ConfigurationRepository,
    @Optional() private readonly prisma?: PrismaService,
  ) {}
  async use(request: Request, response: Response, next: NextFunction) {
    try {
      const { value } = await this.configuration.read('security');
      const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';
      response.once('finish', () => {
        if (
          !this.prisma ||
          !/^\/auth\/(login|mfa\/verify)\/?$/.test(
            request.originalUrl.split('?')[0],
          ) ||
          ![401, 429].includes(response.statusCode)
        )
          return;
        void this.prisma.adminAuditLog
          .create({
            data: {
              actorId: null,
              action:
                response.statusCode === 429
                  ? 'AUTH_LOGIN_BLOCKED'
                  : 'AUTH_LOGIN_FAILED',
              targetType: 'PANEL_SETTING',
              targetId: 'authentication',
              metadata: { ipAddress: ip.slice(0, 64) },
            },
          })
          .catch(() => undefined);
      });
      const body: unknown = request.body;
      const fields =
        body && typeof body === 'object' && !Array.isArray(body)
          ? (body as Record<string, unknown>)
          : {};
      const rawIdentity =
        fields.usernameOrEmail ?? fields.email ?? fields.userId;
      const identity =
        typeof rawIdentity === 'string' || typeof rawIdentity === 'number'
          ? String(rawIdentity).trim().toLowerCase().slice(0, 320)
          : '';
      const ipResult = await this.store.consumeBucket(
        'login-ip',
        ip,
        value.loginIpLimit,
        value.loginWindowMinutes * 60,
      );
      if (!ipResult.allowed) {
        response.setHeader('Retry-After', ipResult.retryAfter);
        throw new HttpException('LOGIN_RATE_LIMITED', 429);
      }
      if (identity) {
        const accountResult = await this.store.consumeBucket(
          'login-account',
          identity,
          value.loginAccountLimit,
          value.loginWindowMinutes * 60,
        );
        if (!accountResult.allowed) {
          response.setHeader('Retry-After', accountResult.retryAfter);
          throw new HttpException('LOGIN_RATE_LIMITED', 429);
        }
      }
      next();
    } catch (error) {
      next(error);
    }
  }
}
