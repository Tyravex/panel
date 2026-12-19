import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { PrismaService } from '@/prisma/prisma.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import {
  decryptSecuritySecret,
  encryptSecuritySecret,
} from '@/infrastructure/security/secret-vault';
import { MethodChallengesService } from './method-challenges.service';
import { MethodLoginService } from './method-login.service';
import {
  containsControlCharacters,
  methodCallback,
  methodOrigin,
} from './method-policy';
import { assertMethodSession } from './method-session';
import { authenticatedSessionId } from '../security/sensitive-actions.service';
@Injectable()
export class OAuthLoginService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plugins: PluginRuntimeService,
    private readonly challenges: MethodChallengesService,
    private readonly login: MethodLoginService,
  ) {}
  private async provider(id: string) {
    const item = (await this.plugins.authenticationProviders()).find(
      (item) => item.id === id,
    );
    if (!item) throw new BadRequestException('LOGIN_PROVIDER_UNAVAILABLE');
    const config = await item.provider.configuration();
    if (
      !config.enabled ||
      !config.keyReady ||
      !config.hasSecret ||
      !config.redirectUri
    )
      throw new BadRequestException('LOGIN_PROVIDER_UNAVAILABLE');
    return { ...item, config };
  }
  async begin(
    providerId: string,
    binding: string,
    userId?: number,
    sessionId?: string,
  ) {
    const item = await this.provider(providerId);
    const verifier = randomBytes(32).toString('base64url'),
      nonce = randomBytes(32).toString('base64url'),
      redirectUri = methodCallback(providerId);
    const state = await this.challenges.issue(
      'OAUTH',
      binding,
      {
        encryptedVerifier: encryptSecuritySecret(
          verifier,
          `oauth-verifier:${providerId}`,
        ),
        nonce,
        redirectUri,
        revision: item.config.revision,
      },
      userId,
      sessionId,
      providerId,
    );
    return {
      url: await item.provider.authorize({
        state,
        verifier,
        nonce,
        redirectUri,
      }),
    };
  }
  async callback(
    providerId: string,
    state: unknown,
    code: unknown,
    binding: string,
    request: Request,
    issuer?: unknown,
  ) {
    const proof = await this.challenges.consume(state, 'OAUTH', binding);
    if (
      proof.providerId !== providerId ||
      typeof state !== 'string' ||
      typeof code !== 'string' ||
      !code ||
      code.length > 4096 ||
      (issuer !== undefined &&
        (typeof issuer !== 'string' || !issuer || issuer.length > 2048)) ||
      typeof proof.context.encryptedVerifier !== 'string' ||
      typeof proof.context.nonce !== 'string' ||
      proof.context.redirectUri !== methodCallback(providerId)
    )
      throw new UnauthorizedException('LOGIN_PROVIDER_VERIFICATION_FAILED');
    const item = await this.provider(providerId);
    if (item.config.revision !== proof.context.revision)
      throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    const identity = await item.provider.verify({
      state,
      code,
      issuer,
      redirectUri: methodCallback(providerId),
      verifier: decryptSecuritySecret(
        proof.context.encryptedVerifier,
        `oauth-verifier:${providerId}`,
      ),
      nonce: proof.context.nonce,
    });
    if (
      !identity ||
      typeof identity.subject !== 'string' ||
      !identity.subject ||
      identity.subject.length > 255 ||
      typeof identity.label !== 'string' ||
      identity.label.length > 120 ||
      containsControlCharacters(identity.label)
    )
      throw new UnauthorizedException('LOGIN_PROVIDER_VERIFICATION_FAILED');
    if (proof.userId && proof.sessionId) {
      if (authenticatedSessionId(request, proof.userId) !== proof.sessionId)
        throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${providerId + '.lifecycle'}))::text`;
          await tx.$queryRaw`SELECT id FROM "User" WHERE id=${proof.userId} FOR UPDATE`;
          const current = (await this.plugins.authenticationProviders(tx)).find(
            (provider) => provider.id === providerId,
          );
          const config = await current?.provider.configuration(tx);
          if (!config?.enabled || config.revision !== item.config.revision)
            throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
          await assertMethodSession(tx, proof.userId!, proof.sessionId!);
          await tx.userExternalIdentity.create({
            data: {
              userId: proof.userId!,
              providerId,
              subject: identity.subject,
              label: identity.label,
            },
          });
          await tx.adminAuditLog.create({
            data: {
              actorId: proof.userId!,
              action: 'ACCOUNT_IDENTITY_LINKED',
              targetType: 'USER',
              targetId: String(proof.userId),
              metadata: { providerId },
            },
          });
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        )
          throw new ConflictException('LOGIN_IDENTITY_ALREADY_LINKED');
        throw error;
      }
      return `${methodOrigin().origin}/profile#login-methods`;
    }
    // Login resolves only an explicit provider/subject binding. Email never selects or creates an account.
    const linked = await this.prisma.userExternalIdentity.findUnique({
      where: { providerId_subject: { providerId, subject: identity.subject } },
    });
    if (!linked) throw new UnauthorizedException('LOGIN_IDENTITY_NOT_LINKED');
    const result = await this.challenges.issue(
      'RESULT',
      binding,
      {
        source: {
          providerId,
          identityId: linked.id,
          revision: item.config.revision,
        },
      },
      linked.userId,
      undefined,
      providerId,
    );
    return `${methodOrigin().origin}/login#method-result=${result}`;
  }
  async result(
    token: unknown,
    binding: string,
    request: Request,
    response: Response,
  ) {
    const proof = await this.challenges.consume(token, 'RESULT', binding);
    if (!proof.userId) throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    return this.login.complete(
      proof.userId,
      proof.context.source as {
        providerId: string;
        identityId: string;
        revision: number;
      },
      binding,
      request,
      response,
    );
  }
}
