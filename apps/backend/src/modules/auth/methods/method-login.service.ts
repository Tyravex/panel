import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { PrismaService } from '@/prisma/prisma.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { AuthService } from '../auth.service';
import { MfaService } from '../security/mfa.service';
import {
  decryptSecuritySecret,
  encryptSecuritySecret,
} from '@/infrastructure/security/secret-vault';
import { MethodChallengesService } from './method-challenges.service';
export type LoginMethodSource = {
  passkeyId?: string;
  providerId?: string;
  identityId?: string;
  revision?: number;
};
@Injectable()
export class MethodLoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly plugins: PluginRuntimeService,
    private readonly challenges: MethodChallengesService,
  ) {}
  async authorize(
    tx: Prisma.TransactionClient,
    userId: number,
    source: LoginMethodSource,
  ) {
    // Lifecycle/policy locks precede account locks, matching administrative updates and their audit FK checks.
    if (source.passkeyId)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(847291,1)::text`;
    else if (source.providerId)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${source.providerId + '.lifecycle'}))::text`;
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
    if (
      !(
        await tx.user.findUnique({
          where: { id: userId },
          select: { isActive: true },
        })
      )?.isActive
    )
      throw new UnauthorizedException('LOGIN_METHOD_UNAVAILABLE');
    if (source.passkeyId) {
      const [settings, key] = await Promise.all([
        tx.authenticationMethodSettings.findUnique({ where: { id: 1 } }),
        tx.userPasskey.findFirst({ where: { id: source.passkeyId, userId } }),
      ]);
      if (!settings?.passkeysEnabled || !key)
        throw new UnauthorizedException('LOGIN_METHOD_UNAVAILABLE');
    } else if (source.providerId && source.identityId) {
      const provider = (await this.plugins.authenticationProviders(tx)).find(
        (item) => item.id === source.providerId,
      );
      const config = await provider?.provider.configuration(tx);
      const identity = await tx.userExternalIdentity.findFirst({
        where: { id: source.identityId, userId, providerId: source.providerId },
      });
      if (
        !identity ||
        !config?.enabled ||
        !config.hasSecret ||
        !config.keyReady ||
        config.revision !== source.revision
      )
        throw new UnauthorizedException('LOGIN_METHOD_UNAVAILABLE');
    } else throw new UnauthorizedException('LOGIN_METHOD_UNAVAILABLE');
  }
  async complete(
    userId: number,
    source: LoginMethodSource,
    binding: string,
    request: Request,
    response: Response,
  ) {
    await this.prisma.$transaction((tx) => this.authorize(tx, userId, source));
    const challenge = await this.mfa.beginLogin(userId);
    if (challenge) {
      const token = await this.challenges.issue(
        'MFA',
        binding,
        {
          source,
          encryptedToken: encryptSecuritySecret(
            challenge.challengeToken,
            `method-mfa:${userId}`,
          ),
        },
        userId,
      );
      return {
        mfaRequired: true,
        challengeToken: token,
        loginMethod: true as const,
      };
    }
    return this.session(userId, source, request, response);
  }
  async verifyMfa(
    token: unknown,
    code: unknown,
    binding: string,
    request: Request,
    response: Response,
  ) {
    const proof = await this.challenges.inspectMfa(token, binding);
    if (!proof.userId || typeof proof.context.encryptedToken !== 'string')
      throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    const source = proof.context.source as LoginMethodSource;
    await this.prisma.$transaction((tx) =>
      this.authorize(tx, proof.userId!, source),
    );
    const userId = await this.mfa.completeLogin(
      decryptSecuritySecret(
        proof.context.encryptedToken,
        `method-mfa:${proof.userId}`,
      ),
      code,
    );
    if (userId !== proof.userId) throw new UnauthorizedException();
    // The existing MFA verifier consumes its proof only on success; a typo must remain retryable.
    await this.challenges.consume(token, 'MFA', binding);
    return this.session(userId, source, request, response, true);
  }
  private async session(
    userId: number,
    source: LoginMethodSource,
    request: Request,
    response: Response,
    mfa = false,
  ) {
    const user = await this.auth.authenticatedUser(userId);
    const tokens = await this.auth.login(user, {
      ipAddress: request.ip ?? request.socket.remoteAddress,
      userAgent: request.get('user-agent'),
      ...(mfa ? { mfaVerifiedAt: new Date() } : {}),
      authorize: (tx) => this.authorize(tx, userId, source),
    });
    const options = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
    };
    response.cookie('access_token', tokens.access_token, options);
    response.cookie('refresh_token', tokens.refresh_token, options);
    return { success: true };
  }
}
