import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { SensitiveActionsService } from './sensitive-actions.service';
import { RegistrationRateLimitStore } from '../registration-rate-limit.store';
import {
  decryptSecuritySecret,
  encryptSecuritySecret,
  securityKey,
} from './secret-vault';
import { newTotpSecret, recoveryCodes, tokenHash, verifyTotp } from './totp';

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuration: ConfigurationRepository,
    private readonly sensitive: SensitiveActionsService,
    private readonly limits: RegistrationRateLimitStore,
  ) {}
  async status(userId: number) {
    const [settings, row] = await Promise.all([
      this.configuration.read('security'),
      this.prisma.userMfa.findUnique({ where: { userId } }),
    ]);
    let keyReady = false;
    try {
      securityKey();
      keyReady = true;
    } catch {
      /* Only readiness is public. */
    }
    return {
      enrollmentEnabled: settings.value.mfaEnabled,
      enabled: !!row?.enabledAt,
      keyReady,
      recoveryCodesRemaining: Array.isArray(row?.recoveryHashes)
        ? row.recoveryHashes.length
        : 0,
      required: settings.value.requireAdminMfa,
      graceEndsAt: settings.value.mfaRequiredSince
        ? new Date(
            Date.parse(settings.value.mfaRequiredSince) +
              settings.value.mfaGraceHours * 3600000,
          ).toISOString()
        : null,
    };
  }
  async beginLogin(userId: number) {
    let row;
    try {
      row = await this.prisma.userMfa.findUnique({
        where: { userId },
        select: { enabledAt: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2021'
      )
        return null;
      throw new ServiceUnavailableException('MFA_UNAVAILABLE');
    }
    if (!row?.enabledAt) return null;
    securityKey();
    const token = randomBytes(32).toString('base64url');
    await this.prisma.authenticationChallenge.create({
      data: {
        userId,
        tokenHash: tokenHash(token),
        purpose: 'MFA_LOGIN',
        expiresAt: new Date(Date.now() + 5 * 60000),
      },
    });
    return { mfaRequired: true as const, challengeToken: token };
  }
  async setup(userId: number, password: unknown, username: string) {
    await this.sensitive.verifyPassword(userId, password);
    if (!(await this.configuration.read('security')).value.mfaEnabled)
      throw new ForbiddenException('MFA_ENROLLMENT_DISABLED');
    securityKey();
    const secret = newTotpSecret();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
      const existing = await tx.userMfa.findUnique({ where: { userId } });
      if (existing?.enabledAt)
        throw new BadRequestException('MFA_ALREADY_ENABLED');
      const pendingSecret = encryptSecuritySecret(secret, `mfa:${userId}`),
        pendingExpiresAt = new Date(Date.now() + 10 * 60000);
      await tx.userMfa.upsert({
        where: { userId },
        create: { userId, pendingSecret, pendingExpiresAt },
        update: { pendingSecret, pendingExpiresAt },
      });
    });
    return {
      secret,
      uri: `otpauth://totp/${encodeURIComponent(`Tyravex:${username}`)}?secret=${secret}&issuer=Tyravex&algorithm=SHA1&digits=6&period=30`,
    };
  }
  async confirm(userId: number, sessionId: string, code: unknown) {
    if (!(await this.configuration.read('security')).value.mfaEnabled)
      throw new ForbiddenException('MFA_ENROLLMENT_DISABLED');
    await this.rateLimit(userId);
    if (typeof code !== 'string')
      throw new BadRequestException('MFA_CODE_INVALID');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
      const row = await tx.userMfa.findUnique({ where: { userId } });
      if (
        row?.enabledAt ||
        !row?.pendingSecret ||
        !row.pendingExpiresAt ||
        row.pendingExpiresAt <= new Date()
      )
        throw new BadRequestException('MFA_SETUP_EXPIRED');
      const counter = verifyTotp(
        decryptSecuritySecret(row.pendingSecret, `mfa:${userId}`),
        code,
      );
      if (counter === null) throw new BadRequestException('MFA_CODE_INVALID');
      const recovery = recoveryCodes(),
        now = new Date();
      await tx.userMfa.update({
        where: { userId },
        data: {
          encryptedSecret: row.pendingSecret,
          pendingSecret: null,
          pendingExpiresAt: null,
          enabledAt: now,
          lastCounter: counter,
          recoveryHashes: recovery.hashes,
        },
      });
      await tx.session.updateMany({
        where: { userId, id: { not: sessionId }, revokedAt: null },
        data: { revokedAt: now },
      });
      const session = await tx.session.updateMany({
        where: {
          userId,
          id: sessionId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { mfaVerifiedAt: now },
      });
      if (session.count !== 1)
        throw new BadRequestException('MFA_SESSION_EXPIRED');
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_MFA_ENABLED',
          targetType: 'USER',
          targetId: String(userId),
        },
      });
      return { recoveryCodes: recovery.codes };
    });
  }
  private async rateLimit(userId: number) {
    const rate = await this.limits.consumeBucket(
      'mfa-user',
      String(userId),
      10,
      900,
    );
    if (!rate.allowed) throw new BadRequestException('MFA_RATE_LIMITED');
  }
  private proof(
    row: {
      encryptedSecret: string | null;
      lastCounter: bigint | null;
      recoveryHashes: Prisma.JsonValue;
    },
    code: string,
    userId: number,
  ) {
    if (!row.encryptedSecret) return null;
    const counter = verifyTotp(
      decryptSecuritySecret(row.encryptedSecret, `mfa:${userId}`),
      code,
      row.lastCounter,
    );
    const hashes = Array.isArray(row.recoveryHashes)
      ? row.recoveryHashes.filter(
          (value): value is string => typeof value === 'string',
        )
      : [];
    const normalized = code.replaceAll('-', '').toUpperCase();
    const recovery = /^[A-F0-9]{24}$/.test(normalized)
      ? tokenHash(normalized)
      : null;
    if (counter === null && (!recovery || !hashes.includes(recovery)))
      return null;
    return {
      lastCounter: counter ?? row.lastCounter,
      recoveryHashes: recovery
        ? hashes.filter((hash) => hash !== recovery)
        : hashes,
    };
  }
  async completeLogin(token: unknown, rawCode: unknown) {
    if (
      typeof token !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(token) ||
      typeof rawCode !== 'string' ||
      rawCode.length > 128
    )
      throw new BadRequestException('MFA_CODE_INVALID');
    const tokenDigest = tokenHash(token),
      reference = await this.prisma.authenticationChallenge.findUnique({
        where: { tokenHash: tokenDigest },
        select: { userId: true },
      });
    if (!reference) throw new BadRequestException('MFA_CODE_INVALID');
    await this.rateLimit(reference.userId);
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${reference.userId})::text`;
      const challenge = await tx.authenticationChallenge.findUnique({
        where: { tokenHash: tokenDigest },
      });
      if (
        !challenge ||
        challenge.purpose !== 'MFA_LOGIN' ||
        challenge.consumedAt ||
        challenge.expiresAt <= new Date() ||
        challenge.attempts >= 5
      )
        return null;
      const row = await tx.userMfa.findUnique({
        where: { userId: reference.userId },
      });
      const proof = row?.enabledAt
        ? this.proof(row, rawCode, reference.userId)
        : null;
      if (!proof) {
        await tx.authenticationChallenge.update({
          where: { id: challenge.id },
          data: { attempts: { increment: 1 } },
        });
        return null;
      }
      await tx.userMfa.update({
        where: { userId: reference.userId },
        data: proof,
      });
      await tx.authenticationChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      return reference.userId;
    });
    if (result === null) throw new BadRequestException('MFA_CODE_INVALID');
    return result;
  }
  async verifySensitiveAction(userId: number, code: unknown) {
    const enabled = await this.prisma.userMfa.findUnique({ where: { userId } });
    if (!enabled?.enabledAt) return null;
    await this.rateLimit(userId);
    if (typeof code !== 'string' || code.length > 128)
      throw new BadRequestException('MFA_CODE_INVALID');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
      const row = await tx.userMfa.findUnique({ where: { userId } });
      const proof = row?.enabledAt ? this.proof(row, code, userId) : null;
      if (!proof) throw new BadRequestException('MFA_CODE_INVALID');
      const verified = await tx.userMfa.update({
        where: { userId },
        data: proof,
      });
      return verified.updatedAt;
    });
  }
  async disable(userId: number, password: unknown, code: unknown) {
    await this.sensitive.verifyPassword(userId, password);
    await this.rateLimit(userId);
    const policy = (await this.configuration.read('security')).value;
    if (policy.requireAdminMfa) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          roles: {
            select: {
              role: { select: { permissions: { select: { name: true } } } },
            },
          },
        },
      });
      if (user?.roles.some((item) => item.role.permissions.length > 0))
        throw new ForbiddenException('MFA_REQUIRED_BY_POLICY');
    }
    if (typeof code !== 'string' || code.length > 128)
      throw new BadRequestException('MFA_CODE_INVALID');
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
      const row = await tx.userMfa.findUnique({ where: { userId } });
      if (!row?.enabledAt || !this.proof(row, code, userId))
        throw new BadRequestException('MFA_CODE_INVALID');
      await tx.userMfa.delete({ where: { userId } });
      await tx.authenticationChallenge.deleteMany({
        where: { userId, purpose: 'MFA_LOGIN' },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_MFA_DISABLED',
          targetType: 'USER',
          targetId: String(userId),
        },
      });
    });
    return { success: true };
  }
  async regenerate(userId: number, password: unknown, code: unknown) {
    await this.sensitive.verifyPassword(userId, password);
    await this.rateLimit(userId);
    if (typeof code !== 'string' || code.length > 128)
      throw new BadRequestException('MFA_CODE_INVALID');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
      const row = await tx.userMfa.findUnique({ where: { userId } });
      const proof = row?.enabledAt ? this.proof(row, code, userId) : null;
      if (!proof) throw new BadRequestException('MFA_CODE_INVALID');
      const recovery = recoveryCodes();
      await tx.userMfa.update({
        where: { userId },
        data: { ...proof, recoveryHashes: recovery.hashes },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_MFA_RECOVERY_REGENERATED',
          targetType: 'USER',
          targetId: String(userId),
        },
      });
      return { recoveryCodes: recovery.codes };
    });
  }
  async consumeRecoveryProof(
    tx: Prisma.TransactionClient,
    userId: number,
    code: unknown,
  ) {
    // Share the replay lock with login, recovery-code regeneration and other sensitive actions.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
    const row = await tx.userMfa.findUnique({ where: { userId } });
    if (!row?.enabledAt) return true;
    if (typeof code !== 'string' || code.length > 128) return false;
    const proof = this.proof(row, code, userId);
    if (!proof) return false;
    await tx.userMfa.update({ where: { userId }, data: proof });
    return true;
  }
}
