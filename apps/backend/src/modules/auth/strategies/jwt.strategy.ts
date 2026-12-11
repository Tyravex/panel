import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '@/prisma/prisma.service';
import { JWTPayload, UserDTO } from '@shared/types';
import { enforceSessionIdle } from '../sessions/session-idle.policy';
import { effectiveIdleMinutes } from '@shared/types';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { filterEnabledNativePermissions } from '@/rbac/plugin-roles/native-plugin-permissions';

const cookieExtractor = (req: Request): string | null => {
  const token: unknown = (req?.cookies as Record<string, unknown> | undefined)
    ?.access_token;
  return typeof token === 'string' ? token : null;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configuration?: ConfigurationRepository,
  ) {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error('JWT_SECRET not defined');
    }

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        cookieExtractor,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
      passReqToCallback: true,
    });
  }

  async validate(
    requestOrPayload: Request | JWTPayload,
    incomingPayload?: JWTPayload,
  ): Promise<UserDTO> {
    const payload = incomingPayload ?? (requestOrPayload as JWTPayload);
    const request = incomingPayload ? (requestOrPayload as Request) : undefined;
    if (payload.tokenType !== 'access') {
      throw new UnauthorizedException('Invalid access token type');
    }

    const userId = Number(payload.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('Invalid user identity');
    }

    if (typeof payload.sid !== 'string' || !payload.sid) {
      throw new UnauthorizedException('Missing session ID');
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
    });

    if (
      !session ||
      session.userId !== userId ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Invalid session');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: true,
              },
            },
          },
        },
      },
    });

    // Reject disabled users even when their access token is still valid.
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or account disabled');
    }

    const roles = user.roles.map((membership) => membership.role.name);
    const policy = this.configuration
      ? await this.configuration.read('security')
      : null;
    await enforceSessionIdle(
      this.prisma,
      session,
      effectiveIdleMinutes(
        user.sessionIdleMinutes,
        policy?.value.maxIdleMinutes,
      ),
      payload.sid,
      userId,
      policy?.value.absoluteLifetimeHours,
    );
    const setupAllowed =
      request &&
      (request.path === '/auth/me' ||
        request.path === '/auth/logout' ||
        request.path === '/auth/activity' ||
        request.path.startsWith('/user/security/'));
    const administrative = user.roles.some(
      (membership) => membership.role.permissions.length > 0,
    );
    const graceUntil = policy?.value.mfaRequiredSince
      ? Date.parse(policy.value.mfaRequiredSince) +
        policy.value.mfaGraceHours * 3600000
      : Infinity;
    if (
      request &&
      policy?.value.requireAdminMfa &&
      administrative &&
      !session.mfaVerifiedAt &&
      Date.now() >= graceUntil &&
      !setupAllowed
    )
      throw new ForbiddenException('MFA_SETUP_REQUIRED');

    const permissions = [
      ...new Set(
        user.roles.flatMap((membership) =>
          membership.role.permissions.map((permission) => permission.name),
        ),
      ),
    ];

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      avatar: user.avatar,
      language: user.language,
      roles,
      permissions: await filterEnabledNativePermissions(
        this.prisma,
        permissions,
      ),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
