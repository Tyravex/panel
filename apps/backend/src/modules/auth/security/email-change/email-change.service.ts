import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { isEmail } from 'class-validator';
import type { AccountEmailStatus } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { AccountCredentialStore } from '@/modules/account/credentials/account-credential.store';
import {
  equalHash,
  hashCredential,
  record,
  isCredentialId,
} from '@/modules/account/credentials/credential-input';
import {
  PanelMailService,
  publicPanelUrl,
} from '@/modules/system-settings/mail/panel-mail.service';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import { SensitiveActionsService } from '../sensitive-actions.service';
import { MfaService } from '../mfa.service';

type Change = {
  id: string;
  userId: number;
  oldEmail: string;
  newEmail: string;
  securityFingerprint: string;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
};
const fingerprint = (user: { email: string; password: string }) =>
  hashCredential(`${user.email}:${user.password}`);
export function newEmail(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.length > 254 ||
    !isEmail(value.trim(), {
      allow_display_name: false,
      allow_utf8_local_part: false,
      require_tld: true,
    })
  )
    throw new BadRequestException('INVALID_EMAIL');
  return value.trim().toLowerCase();
}
@Injectable()
export class EmailChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: AccountCredentialStore,
    private readonly sensitive: SensitiveActionsService,
    private readonly mfa: MfaService,
    private readonly mail: PanelMailService,
    private readonly tasks: SystemTaskRepository,
  ) {}
  async status(actor: number): Promise<AccountEmailStatus> {
    const [user, mail, changeAvailable] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: actor },
        select: { emailVerifiedAt: true },
      }),
      this.mail.readiness(),
      this.store.available('AccountEmailChange'),
    ]);
    const pending = changeAvailable
      ? (
          await this.prisma.$queryRaw<
            Change[]
          >`SELECT "id","newEmail","expiresAt" FROM "AccountEmailChange" WHERE "userId"=${actor} AND "consumedAt" IS NULL AND "expiresAt">CURRENT_TIMESTAMP ORDER BY "createdAt" DESC LIMIT 1`
        )[0]
      : null;
    return {
      verified: !!user.emailVerifiedAt,
      mailReady: mail.ready,
      publicUrlReady: mail.publicUrlReady,
      changeAvailable,
      pending: pending
        ? {
            id: pending.id,
            email: pending.newEmail,
            expiresAt: pending.expiresAt.toISOString(),
          }
        : null,
    };
  }
  async request(actor: number, input: unknown) {
    const value = record(input, ['email', 'confirmationPassword', 'code']);
    const email = newEmail(value.email),
      readiness = await this.mail.readiness();
    if (!readiness.ready || !readiness.publicUrlReady)
      throw new ServiceUnavailableException('SMTP_CONFIGURATION_REQUIRED');
    if (!(await this.store.available('AccountEmailChange')))
      throw new ServiceUnavailableException('ACCOUNT_MIGRATION_REQUIRED');
    const snapshot = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor },
      select: { email: true, password: true },
    });
    await this.sensitive.verifyPassword(actor, value.confirmationPassword);
    if (email === snapshot.email.toLowerCase())
      throw new BadRequestException('ACCOUNT_EMAIL_UNCHANGED');
    const id = randomUUID(),
      token = randomBytes(32).toString('base64url'),
      expires = new Date(Date.now() + 30 * 60000);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${actor} FOR UPDATE`;
      const current = await tx.user.findUniqueOrThrow({
        where: { id: actor },
        select: { email: true, password: true, isActive: true },
      });
      if (!current.isActive || fingerprint(current) !== fingerprint(snapshot))
        throw new BadRequestException('ACCOUNT_SESSION_CHANGED');
      if (!(await this.mfa.consumeRecoveryProof(tx, actor, value.code)))
        throw new BadRequestException('ACCOUNT_MFA_REQUIRED');
      if (
        await tx.user.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
          select: { id: true },
        })
      )
        throw new ConflictException('ACCOUNT_EMAIL_UNAVAILABLE');
      await tx.$executeRaw`UPDATE "AccountEmailChange" SET "consumedAt"=CURRENT_TIMESTAMP WHERE "userId"=${actor} AND "consumedAt" IS NULL`;
      await tx.$executeRaw`INSERT INTO "AccountEmailChange" ("id","userId","oldEmail","newEmail","securityFingerprint","tokenHash","expiresAt") VALUES (${id}::uuid,${actor},${snapshot.email},${email},${fingerprint(snapshot)},${hashCredential(token)},${expires})`;
      // The verification token is persisted only inside the encrypted durable mail task.
      await this.tasks.enqueueAccountMail(tx, { changeId: id, token }, actor);
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'ACCOUNT_EMAIL_CHANGE_REQUESTED',
          targetType: 'USER',
          targetId: String(actor),
        },
      });
    });
    return { requested: true, expiresAt: expires.toISOString() };
  }
  async cancel(actor: number, id: string) {
    if (!isCredentialId(id))
      throw new BadRequestException('ACCOUNT_INPUT_INVALID');
    if (!(await this.store.available('AccountEmailChange')))
      throw new ServiceUnavailableException('ACCOUNT_MIGRATION_REQUIRED');
    await this.prisma.$transaction(async (tx) => {
      const changed =
        await tx.$executeRaw`UPDATE "AccountEmailChange" SET "consumedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}::uuid AND "userId"=${actor} AND "consumedAt" IS NULL`;
      if (changed)
        await tx.adminAuditLog.create({
          data: {
            actorId: actor,
            action: 'ACCOUNT_EMAIL_CHANGE_CANCELLED',
            targetType: 'USER',
            targetId: String(actor),
          },
        });
    });
    return { cancelled: true };
  }
  async deliver(payload: Record<string, unknown>) {
    const id = payload.changeId,
      token = payload.token;
    if (
      typeof id !== 'string' ||
      !isCredentialId(id) ||
      typeof token !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(token)
    )
      throw new Error('INVALID_MAIL_TASK');
    const row = (
      await this.prisma.$queryRaw<
        Change[]
      >`SELECT * FROM "AccountEmailChange" WHERE "id"=${id}::uuid`
    )[0];
    if (
      !row ||
      row.consumedAt ||
      row.expiresAt <= new Date() ||
      !equalHash(hashCredential(token), row.tokenHash)
    )
      return { delivered: false };
    const user = await this.prisma.user.findUnique({
      where: { id: row.userId },
      select: { email: true, password: true, language: true, isActive: true },
    });
    if (!user?.isActive || fingerprint(user) !== row.securityFingerprint)
      return { delivered: false };
    const link = `${publicPanelUrl()}/confirm-email-change?id=${id}&token=${encodeURIComponent(token)}`;
    const pl = user.language === 'pl';
    await this.mail.sendText(
      row.newEmail,
      pl
        ? 'Tyravex — potwierdź nowy adres e-mail'
        : 'Tyravex — confirm your new email address',
      `${pl ? 'Potwierdź zmianę adresu. Link jest ważny przez 30 minut:' : 'Confirm your email change. This link expires after 30 minutes:'}\n\n${link}`,
    );
    await this.mail.sendText(
      row.oldEmail,
      pl
        ? 'Tyravex — zlecono zmianę adresu e-mail'
        : 'Tyravex — email change requested',
      pl
        ? 'Zlecono zmianę adresu e-mail Twojego konta. Jeśli to nie Ty, zaloguj się i anuluj zmianę w ustawieniach konta.'
        : 'An email change was requested for your account. If this was not you, sign in and cancel it in your account settings.',
    );
    return { delivered: true };
  }
  async complete(input: unknown) {
    const value = record(input, ['id', 'token']);
    if (
      typeof value.id !== 'string' ||
      !isCredentialId(value.id) ||
      typeof value.token !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(value.token)
    )
      throw new BadRequestException('ACCOUNT_EMAIL_LINK_INVALID');
    if (!(await this.store.available('AccountEmailChange')))
      throw new BadRequestException('ACCOUNT_EMAIL_LINK_INVALID');
    try {
      await this.prisma.$transaction(async (tx) => {
        const initial = (
          await tx.$queryRaw<
            Change[]
          >`SELECT * FROM "AccountEmailChange" WHERE "id"=${value.id}::uuid`
        )[0];
        if (!initial)
          throw new BadRequestException('ACCOUNT_EMAIL_LINK_INVALID');
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${initial.userId} FOR UPDATE`;
        const row = (
          await tx.$queryRaw<
            Change[]
          >`SELECT * FROM "AccountEmailChange" WHERE "id"=${value.id}::uuid FOR UPDATE`
        )[0];
        if (!row) throw new BadRequestException('ACCOUNT_EMAIL_LINK_INVALID');
        const user = await tx.user.findUnique({
          where: { id: row.userId },
          select: { email: true, password: true, isActive: true },
        });
        if (
          !user?.isActive ||
          row.consumedAt ||
          row.expiresAt <= new Date() ||
          !equalHash(hashCredential(value.token as string), row.tokenHash) ||
          fingerprint(user) !== row.securityFingerprint
        )
          throw new BadRequestException('ACCOUNT_EMAIL_LINK_INVALID');
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${row.newEmail}, 847210))::text`;
        if (
          await tx.user.findFirst({
            where: { email: { equals: row.newEmail, mode: 'insensitive' } },
            select: { id: true },
          })
        )
          throw new ConflictException('ACCOUNT_EMAIL_UNAVAILABLE');
        await tx.user.update({
          where: { id: row.userId },
          data: { email: row.newEmail, emailVerifiedAt: new Date() },
        });
        await tx.$executeRaw`UPDATE "AccountEmailChange" SET "consumedAt"=CURRENT_TIMESTAMP WHERE "userId"=${row.userId} AND "consumedAt" IS NULL`;
        await tx.session.updateMany({
          where: { userId: row.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.authenticationChallenge.updateMany({
          where: { userId: row.userId, consumedAt: null },
          data: { consumedAt: new Date() },
        });
        await tx.$executeRaw`UPDATE "AccountApiKey" SET "revokedAt"=CURRENT_TIMESTAMP WHERE "userId"=${row.userId} AND "revokedAt" IS NULL`;
        await tx.adminAuditLog.create({
          data: {
            actorId: row.userId,
            action: 'ACCOUNT_EMAIL_CHANGED',
            targetType: 'USER',
            targetId: String(row.userId),
          },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002')
        throw new ConflictException('ACCOUNT_EMAIL_UNAVAILABLE');
      throw error;
    }
    return { success: true };
  }
}
