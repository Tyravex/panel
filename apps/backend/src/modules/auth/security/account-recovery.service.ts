import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import {
  PanelMailService,
  publicPanelUrl,
} from '@/modules/system-settings/mail/panel-mail.service';
import { securityKey } from './secret-vault';
import { SensitiveActionsService } from './sensitive-actions.service';
import { MfaService } from './mfa.service';
import { tokenHash } from './totp';
import { EmailChangeService } from './email-change/email-change.service';

@Injectable()
export class AccountRecoveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tasks: SystemTaskRepository,
    private readonly mail: PanelMailService,
    private readonly sensitive: SensitiveActionsService,
    private readonly mfa: MfaService,
    @Optional() private readonly emailChange?: EmailChangeService,
  ) {}
  async requestReset(email: unknown) {
    // Every syntactically valid address follows the same queued path, even if no account exists.
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )
      throw new BadRequestException('INVALID_EMAIL');
    const ready = await this.mail.readiness();
    if (!ready.ready || !ready.publicUrlReady) return { success: true };
    try {
      securityKey();
    } catch {
      return { success: true };
    }
    await this.tasks.enqueue(
      'ACCOUNT_RECOVERY',
      { email: email.trim().toLowerCase() },
      { encrypted: true },
    );
    return { success: true };
  }
  async requestVerification(userId: number, password: unknown) {
    await this.sensitive.verifyPassword(userId, password);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, username: true },
    });
    publicPanelUrl();
    securityKey();
    if (!(await this.mail.readiness()).ready)
      throw new BadRequestException('SMTP_CONFIGURATION_REQUIRED');
    return this.tasks.enqueue(
      'EMAIL_VERIFY',
      { email: user.email, userId },
      {
        encrypted: true,
        dedupeKey: `email-verify:${userId}:${Math.floor(Date.now() / 60000)}`,
        actor: { id: userId, username: user.username },
      },
    );
  }
  async deliver(
    kind: 'ACCOUNT_RECOVERY' | 'EMAIL_VERIFY',
    payload: Record<string, unknown>,
  ) {
    if (kind === 'EMAIL_VERIFY' && typeof payload.changeId === 'string') {
      if (!this.emailChange) throw new Error('EMAIL_CHANGE_HANDLER_REQUIRED');
      return this.emailChange.deliver(payload);
    }
    if (typeof payload.email !== 'string') throw new Error('INVALID_MAIL_TASK');
    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: payload.email, mode: 'insensitive' },
        isActive: true,
        ...(kind === 'EMAIL_VERIFY' ? { id: Number(payload.userId) } : {}),
      },
      select: {
        id: true,
        email: true,
        username: true,
        language: true,
        password: true,
      },
    });
    if (!user) return { delivered: false };
    const token = randomBytes(32).toString('base64url'),
      purpose = kind === 'ACCOUNT_RECOVERY' ? 'PASSWORD_RESET' : 'EMAIL_VERIFY';
    const digest = tokenHash(`${token}:${user.email}:${user.password}`);
    await this.prisma.authenticationChallenge.create({
      data: {
        userId: user.id,
        purpose,
        tokenHash: digest,
        expiresAt: new Date(
          Date.now() + (kind === 'ACCOUNT_RECOVERY' ? 30 * 60000 : 86400000),
        ),
      },
    });
    const link = `${publicPanelUrl()}/${kind === 'ACCOUNT_RECOVERY' ? 'reset-password' : 'verify-email'}?user=${user.id}&token=${encodeURIComponent(token)}`;
    const polish = user.language === 'pl';
    const title =
      kind === 'ACCOUNT_RECOVERY'
        ? polish
          ? 'Tyravex — zmiana hasła'
          : 'Tyravex — password reset'
        : polish
          ? 'Tyravex — potwierdzenie adresu e-mail'
          : 'Tyravex — email verification';
    await this.mail.sendText(
      user.email,
      title,
      `${polish ? 'Otwórz poniższy link, aby kontynuować:' : 'Open this link to continue:'}\n\n${link}\n\n${polish ? 'Jeśli nie zlecano tej operacji, zignoruj wiadomość.' : 'If you did not request this operation, ignore this message.'}`,
    );
    return { delivered: true };
  }
  async complete(
    userId: unknown,
    token: unknown,
    purpose: 'PASSWORD_RESET' | 'EMAIL_VERIFY',
    rawPassword?: unknown,
    mfaCode?: unknown,
  ) {
    const id = Number(userId);
    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      typeof token !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(token)
    )
      throw new BadRequestException('RECOVERY_LINK_INVALID');
    if (
      purpose === 'PASSWORD_RESET' &&
      (typeof rawPassword !== 'string' ||
        rawPassword.length < 12 ||
        rawPassword.length > 128 ||
        Buffer.byteLength(rawPassword, 'utf8') > 72)
    )
      throw new BadRequestException('INVALID_PASSWORD_INPUT');
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { email: true, password: true, isActive: true },
    });
    if (!user?.isActive) throw new BadRequestException('RECOVERY_LINK_INVALID');
    const digest = tokenHash(`${token}:${user.email}:${user.password}`);
    const reference = await this.prisma.authenticationChallenge.findUnique({
      where: { tokenHash: digest },
    });
    if (
      !reference ||
      reference.purpose !== purpose ||
      reference.consumedAt ||
      reference.expiresAt <= new Date() ||
      reference.attempts >= 5
    )
      throw new BadRequestException('RECOVERY_LINK_INVALID');
    const password =
      purpose === 'PASSWORD_RESET'
        ? await bcrypt.hash(rawPassword as string, 12)
        : undefined;
    const completed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${id})::text`;
      const challenge = await tx.authenticationChallenge.findUnique({
        where: { tokenHash: digest },
      });
      if (
        !challenge ||
        challenge.consumedAt ||
        challenge.expiresAt <= new Date() ||
        challenge.attempts >= 5
      )
        return false;
      if (
        purpose === 'PASSWORD_RESET' &&
        !(await this.mfa.consumeRecoveryProof(tx, id, mfaCode))
      ) {
        await tx.authenticationChallenge.update({
          where: { id: challenge.id },
          data: { attempts: { increment: 1 } },
        });
        return false;
      }
      const changed = await tx.user.updateMany({
        where: {
          id,
          isActive: true,
          email: user.email,
          password: user.password,
        },
        data: {
          ...(password ? { password } : {}),
          emailVerifiedAt: new Date(),
        },
      });
      if (changed.count !== 1)
        throw new BadRequestException('RECOVERY_LINK_INVALID');
      await tx.authenticationChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      if (password) {
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.authenticationChallenge.updateMany({
          where: { userId: id, consumedAt: null },
          data: { consumedAt: new Date() },
        });
      }
      await tx.adminAuditLog.create({
        data: {
          actorId: id,
          action: password
            ? 'ACCOUNT_PASSWORD_RESET'
            : 'ACCOUNT_EMAIL_VERIFIED',
          targetType: 'USER',
          targetId: String(id),
        },
      });
      return true;
    });
    if (!completed)
      throw new BadRequestException('RECOVERY_LINK_OR_MFA_INVALID');
    return { success: true };
  }
}
