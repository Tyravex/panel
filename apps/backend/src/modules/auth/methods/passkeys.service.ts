import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { PrismaService } from '@/prisma/prisma.service';
import { SensitiveActionsService } from '../security/sensitive-actions.service';
import { MethodChallengesService } from './method-challenges.service';
import { MethodSettingsService } from './method-settings.service';
import { MethodLoginService } from './method-login.service';
import { methodName } from './method-policy';
import { assertMethodSession } from './method-session';
@Injectable()
export class PasskeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sensitive: SensitiveActionsService,
    private readonly challenges: MethodChallengesService,
    private readonly settings: MethodSettingsService,
    private readonly login: MethodLoginService,
  ) {}
  async registration(
    userId: number,
    sessionId: string,
    password: unknown,
    binding: string,
    name: unknown,
  ) {
    await this.sensitive.verifyPassword(userId, password);
    const { origin, rpId } = await this.settings.requireEnabled();
    const label = methodName(name);
    const [user, keys] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { username: true },
      }),
      this.prisma.userPasskey.findMany({ where: { userId } }),
    ]);
    if (keys.length >= 10)
      throw new BadRequestException('PASSKEY_LIMIT_REACHED');
    const options = await generateRegistrationOptions({
      rpName: 'Tyravex',
      rpID: rpId,
      userID: new Uint8Array(Buffer.from(`tyravex:user:${userId}`)),
      userName: user.username,
      attestationType: 'none',
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
      excludeCredentials: keys.map((key) => ({ id: key.credentialId })),
    });
    const token = await this.challenges.issue(
      'REGISTER',
      binding,
      { challenge: options.challenge, origin, rpId, name: label },
      userId,
      sessionId,
    );
    return { token, options };
  }
  async register(
    userId: number,
    sessionId: string,
    token: unknown,
    credential: RegistrationResponseJSON,
    binding: string,
  ) {
    const proof = await this.challenges.consume(
      token,
      'REGISTER',
      binding,
      userId,
      sessionId,
    );
    const deployment = await this.settings.requireEnabled();
    if (
      proof.context.origin !== deployment.origin ||
      proof.context.rpId !== deployment.rpId ||
      typeof proof.context.challenge !== 'string'
    )
      throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    let result;
    try {
      result = await verifyRegistrationResponse({
        response: credential,
        expectedChallenge: proof.context.challenge,
        expectedOrigin: deployment.origin,
        expectedRPID: deployment.rpId,
        requireUserVerification: true,
      });
    } catch {
      throw new BadRequestException('PASSKEY_VERIFICATION_FAILED');
    }
    if (!result.verified || !result.registrationInfo)
      throw new BadRequestException('PASSKEY_VERIFICATION_FAILED');
    const { credential: key } = result.registrationInfo;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(847291,1)::text`;
        if (
          !(
            await tx.authenticationMethodSettings.findUnique({
              where: { id: 1 },
            })
          )?.passkeysEnabled
        )
          throw new UnauthorizedException('PASSKEYS_UNAVAILABLE');
        await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
        await assertMethodSession(tx, userId, sessionId);
        if ((await tx.userPasskey.count({ where: { userId } })) >= 10)
          throw new BadRequestException('PASSKEY_LIMIT_REACHED');
        await tx.userPasskey.create({
          data: {
            userId,
            credentialId: key.id,
            publicKey: Buffer.from(key.publicKey),
            counter: BigInt(key.counter),
            transports: key.transports ?? [],
            name: methodName(proof.context.name),
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: userId,
            action: 'ACCOUNT_PASSKEY_ADDED',
            targetType: 'USER',
            targetId: String(userId),
          },
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('PASSKEY_ALREADY_REGISTERED');
      throw error;
    }
    return { success: true };
  }
  async authentication(binding: string) {
    const { origin, rpId } = await this.settings.requireEnabled();
    const options = await generateAuthenticationOptions({
      rpID: rpId,
      userVerification: 'required',
    });
    const token = await this.challenges.issue('AUTHENTICATE', binding, {
      challenge: options.challenge,
      origin,
      rpId,
    });
    return { token, options };
  }
  async authenticate(
    token: unknown,
    credential: AuthenticationResponseJSON,
    binding: string,
    request: Request,
    response: Response,
  ) {
    const proof = await this.challenges.consume(token, 'AUTHENTICATE', binding);
    const deployment = await this.settings.requireEnabled();
    if (
      !credential ||
      typeof credential.id !== 'string' ||
      credential.id.length > 1400 ||
      proof.context.origin !== deployment.origin ||
      proof.context.rpId !== deployment.rpId ||
      typeof proof.context.challenge !== 'string'
    )
      throw new UnauthorizedException('PASSKEY_VERIFICATION_FAILED');
    const key = await this.prisma.userPasskey.findUnique({
      where: { credentialId: credential.id },
      include: { user: { select: { isActive: true } } },
    });
    if (!key?.user.isActive)
      throw new UnauthorizedException('PASSKEY_VERIFICATION_FAILED');
    const handle = credential.response?.userHandle;
    if (
      handle &&
      handle !== Buffer.from(`tyravex:user:${key.userId}`).toString('base64url')
    )
      throw new UnauthorizedException('PASSKEY_VERIFICATION_FAILED');
    let result;
    try {
      result = await verifyAuthenticationResponse({
        response: credential,
        expectedChallenge: proof.context.challenge,
        expectedOrigin: deployment.origin,
        expectedRPID: deployment.rpId,
        requireUserVerification: true,
        credential: {
          id: key.credentialId,
          publicKey: new Uint8Array(key.publicKey),
          counter: Number(key.counter),
        },
      });
    } catch {
      throw new UnauthorizedException('PASSKEY_VERIFICATION_FAILED');
    }
    if (!result.verified)
      throw new UnauthorizedException('PASSKEY_VERIFICATION_FAILED');
    const updated = await this.prisma.userPasskey.updateMany({
      where: { id: key.id, counter: key.counter },
      data: {
        counter: BigInt(result.authenticationInfo.newCounter),
        lastUsedAt: new Date(),
      },
    });
    if (updated.count !== 1)
      throw new UnauthorizedException('PASSKEY_VERIFICATION_FAILED');
    return this.login.complete(
      key.userId,
      { passkeyId: key.id },
      binding,
      request,
      response,
    );
  }
}
