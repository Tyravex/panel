import * as bcrypt from 'bcryptjs';
import type { Prisma } from '@prisma/client';
import { enforceSessionIdle } from './sessions/session-idle.policy';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { effectiveIdleMinutes } from '@shared/types';
import { admitSession } from './sessions/session-admission';
import { tokenHash } from './security/totp';
import { AuthTokenResponse, JWTPayload, UserDTO } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { RegistrationSettingsService } from './registration-settings.service';
import { validateRegistrationInput } from './registration-input.validator';
import { createUserWithDefaultRole } from '@/rbac/create-user-with-default-role';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { filterEnabledNativePermissions } from '@/rbac/plugin-roles/native-plugin-permissions';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly registrationSettings?: RegistrationSettingsService,
    @Optional() private readonly configuration?: ConfigurationRepository,
    @Optional() private readonly plugins?: PluginRuntimeService,
  ) {}

  async validateUser(
    usernameOrEmail: string,
    password: string,
  ): Promise<UserDTO | null> {
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: usernameOrEmail }, { username: usernameOrEmail }],
      },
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

    // Disabled accounts cannot authenticate.
    if (!user || !user.isActive) return null;

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) return null;

    return this.toUserDTO(user);
  }

  async authenticatedUser(userId: number): Promise<UserDTO> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: { include: { role: { include: { permissions: true } } } },
      },
    });
    if (!user?.isActive) throw new UnauthorizedException('Account disabled');
    return this.toUserDTO(user);
  }

  async login(
    user: UserDTO,
    context?: {
      ipAddress?: string;
      userAgent?: string;
      mfaVerifiedAt?: Date;
      authorize?: (tx: Prisma.TransactionClient) => Promise<void>;
    },
  ): Promise<AuthTokenResponse> {
    if (!process.env.JWT_REFRESH_SECRET) {
      throw new Error('JWT_REFRESH_SECRET missing');
    }

    const policy = this.configuration
      ? (await this.configuration.read('security')).value
      : null;
    const lifetimeHours = policy?.absoluteLifetimeHours ?? 168;
    const { session, revokedIds } = await admitSession(
      this.prisma,
      {
        userId: user.id,
        ...(context
          ? {
              ipAddress: context.ipAddress?.slice(0, 64),
              userAgent: context.userAgent?.slice(0, 256),
              mfaVerifiedAt: context.mfaVerifiedAt,
            }
          : {}),
        expiresAt: new Date(Date.now() + lifetimeHours * 3600000),
      },
      policy?.maxConcurrentSessions ?? null,
      !!this.configuration,
      context?.authorize,
    );
    revokedIds.forEach((id) => this.notificationsGateway.disconnectSession(id));

    const payload = {
      sub: user.id,
      email: user.email,
      sid: session.id,
    };

    const access_token = this.jwtService.sign(
      {
        ...payload,
        tokenType: 'access',
      },
      {
        expiresIn: '1h',
      },
    );

    const refresh_token = this.jwtService.sign(
      {
        ...payload,
        tokenType: 'refresh',
      },
      {
        expiresIn: this.configuration
          ? Math.max(
              1,
              Math.floor((session.expiresAt.getTime() - Date.now()) / 1000),
            )
          : '7d',
        secret: process.env.JWT_REFRESH_SECRET,
      },
    );

    if (context)
      await this.prisma.session.update({
        where: { id: session.id },
        data: { refreshTokenHash: tokenHash(refresh_token) },
      });
    // Login is complete only after both tokens and the session are ready.
    // Optional analytics must not turn a successful authentication into a failure.
    await this.plugins?.loginSuccess(user.id, new Date());
    await Promise.resolve(
      this.prisma.adminAuditLog?.create({
        data: {
          actorId: user.id,
          action: 'ACCOUNT_LOGIN',
          targetType: 'USER',
          targetId: String(user.id),
          metadata: {
            ...(context?.ipAddress
              ? { ipAddress: context.ipAddress.slice(0, 64) }
              : {}),
            ...(context?.userAgent
              ? { userAgent: context.userAgent.slice(0, 256) }
              : {}),
          },
        },
      }),
    ).catch(() => undefined);
    return { access_token, refresh_token, user };
  }

  async refreshToken(refreshToken: string) {
    const refreshSecret = process.env.JWT_REFRESH_SECRET;

    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET missing');
    }

    try {
      const payload = this.jwtService.verify<JWTPayload>(refreshToken, {
        secret: refreshSecret,
      });

      if (payload.tokenType !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token type');
      }

      const userId = Number(payload.sub);

      if (
        !Number.isSafeInteger(userId) ||
        userId <= 0 ||
        typeof payload.sid !== 'string' ||
        !payload.sid
      ) {
        throw new UnauthorizedException('Invalid refresh token');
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
      if (
        session.refreshTokenHash &&
        session.refreshTokenHash !== tokenHash(refreshToken)
      )
        throw new UnauthorizedException('Invalid refresh token');
      if (session.refreshTokenHash === null)
        await this.prisma.session.updateMany({
          where: {
            id: session.id,
            userId,
            revokedAt: null,
            refreshTokenHash: null,
          },
          data: { refreshTokenHash: tokenHash(refreshToken) },
        });

      // A valid session cannot restore access to a disabled account.
      const account = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { isActive: true, sessionIdleMinutes: true },
      });
      if (!account?.isActive) {
        throw new UnauthorizedException('Account disabled');
      }
      const policy = this.configuration
        ? (await this.configuration.read('security')).value
        : null;
      await enforceSessionIdle(
        this.prisma,
        session,
        effectiveIdleMinutes(
          account.sessionIdleMinutes,
          policy?.maxIdleMinutes,
        ),
        payload.sid,
        userId,
        policy?.absoluteLifetimeHours,
      );

      const access_token = this.jwtService.sign({
        sub: userId,
        email: payload.email,
        sid: session.id,
        tokenType: 'access',
      });

      return { access_token };
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async register(
    username: string,
    email: string,
    password: string,
    firstName?: string,
    lastName?: string,
  ): Promise<UserDTO> {
    // Fail closed when the setting is missing, disabled, or cannot be read.
    if (!(await this.registrationSettings?.isRegistrationEnabled())) {
      throw new ForbiddenException('Public registration is disabled');
    }

    const validated = validateRegistrationInput({
      username,
      email,
      password,
      ...(firstName !== undefined ? { firstName } : {}),
      ...(lastName !== undefined ? { lastName } : {}),
    });
    const hashed = await bcrypt.hash(validated.password, 10);

    let user;
    try {
      user = await this.prisma.$transaction(async (tx) =>
        createUserWithDefaultRole(
          tx,
          {
            username: validated.username,
            email: validated.email,
            password: hashed,
            ...(validated.firstName !== undefined
              ? { firstName: validated.firstName }
              : {}),
            ...(validated.lastName !== undefined
              ? { lastName: validated.lastName }
              : {}),
          },
          {
            id: true,
            username: true,
            email: true,
            firstName: true,
            lastName: true,
            avatar: true,
            language: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
            roles: {
              include: {
                role: {
                  include: { permissions: true },
                },
              },
            },
          },
        ),
      );
    } catch (error: unknown) {
      // Map only recognized unique fields to user-friendly messages.
      if (
        error !== null &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const meta = 'meta' in error ? error.meta : undefined;
        const target =
          meta !== null && typeof meta === 'object' && 'target' in meta
            ? meta.target
            : undefined;
        const fields =
          Array.isArray(target) &&
          target.every((field) => typeof field === 'string')
            ? target
            : typeof target === 'string'
              ? [target]
              : [];

        if (fields.length === 1 && fields[0] === 'username') {
          throw new ConflictException(
            'Ta nazwa użytkownika jest już zajęta. Wybierz inną.',
          );
        }
        if (fields.length === 1 && fields[0] === 'email') {
          throw new ConflictException('Ten adres e-mail jest już używany.');
        }
        throw new ConflictException(
          'Nie można utworzyć konta z podanymi danymi.',
        );
      }
      throw error;
    }

    return this.toUserDTO(user);
  }

  async logout(refreshToken: string): Promise<void> {
    const refreshSecret = process.env.JWT_REFRESH_SECRET;

    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET missing');
    }

    let payload: JWTPayload;

    try {
      payload = this.jwtService.verify<JWTPayload>(refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (payload.tokenType !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token type');
    }

    await this.revokeSession(payload);
  }

  async logoutWithAccessToken(accessToken: string): Promise<void> {
    const accessSecret = process.env.JWT_SECRET;

    if (!accessSecret) {
      throw new Error('JWT_SECRET missing');
    }

    let payload: JWTPayload;

    try {
      payload = this.jwtService.verify<JWTPayload>(accessToken, {
        secret: accessSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid access token');
    }

    if (payload.tokenType !== 'access') {
      throw new UnauthorizedException('Invalid access token type');
    }

    await this.revokeSession(payload);
  }

  private async revokeSession(payload: JWTPayload): Promise<void> {
    const userId = Number(payload.sub);

    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      typeof payload.sid !== 'string' ||
      !payload.sid
    ) {
      throw new UnauthorizedException('Invalid session identity');
    }

    const result = await this.prisma.session.updateMany({
      where: {
        id: payload.sid,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    if (result.count !== 1) {
      throw new UnauthorizedException('Invalid session');
    }

    // Disconnect sockets only after successful database revocation.
    this.notificationsGateway.disconnectSession(payload.sid);
  }

  // Map a database user to a public DTO without exposing credentials.
  private async toUserDTO(
    user: Pick<
      Prisma.UserGetPayload<{
        include: {
          roles: { include: { role: { include: { permissions: true } } } };
        };
      }>,
      | 'id'
      | 'username'
      | 'email'
      | 'avatar'
      | 'language'
      | 'roles'
      | 'createdAt'
      | 'updatedAt'
    >,
  ): Promise<UserDTO> {
    const memberships = Array.isArray(user.roles) ? user.roles : [];

    const roles: string[] = memberships.map(
      (membership) => membership.role.name,
    );

    const permissions: string[] = [
      ...new Set<string>(
        memberships.flatMap((membership) =>
          membership.role.permissions.map((permission) => permission.name),
        ),
      ),
    ];

    return {
      id: user.id,
      username: user.username,
      email: user.email,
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
