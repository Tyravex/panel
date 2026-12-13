import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import {
  decryptSecuritySecret,
  encryptSecuritySecret,
} from '@/infrastructure/security/secret-vault';
import { DEFAULT_CONFIGURATION, upgradeConfiguration } from '@shared/types';

type Actor = { id: number; username: string };
type CredentialSource = 'stored' | 'environment' | 'missing';

@Injectable()
export class MailCredentialsService {
  constructor(private readonly db: PrismaService) {}
  private async stored() {
    try {
      return await this.db.panelMailCredential.findUnique({ where: { id: 1 } });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2021'
      )
        return null;
      throw new ServiceUnavailableException('SMTP_CREDENTIALS_UNAVAILABLE');
    }
  }
  async status(
    host: string,
    username: string,
  ): Promise<{ configured: boolean; source: CredentialSource }> {
    const row = await this.stored();
    if (
      username &&
      row?.host === host.toLowerCase() &&
      row.username === username
    )
      return { configured: true, source: 'stored' };
    const environment =
      !!username &&
      !!process.env.SMTP_PASSWORD &&
      process.env.SMTP_AUTH_HOST?.toLowerCase() === host.toLowerCase();
    return {
      configured: environment,
      source: environment ? 'environment' : 'missing',
    };
  }
  async password(host: string, username: string): Promise<string | undefined> {
    if (!username) return undefined;
    const row = await this.stored();
    if (row?.host === host.toLowerCase() && row.username === username)
      return decryptSecuritySecret(
        row.encryptedPassword,
        `smtp:${row.host}:${row.username}`,
      );
    if (process.env.SMTP_AUTH_HOST?.toLowerCase() === host.toLowerCase())
      return process.env.SMTP_PASSWORD || undefined;
    return undefined;
  }
  async save(
    host: unknown,
    username: unknown,
    password: unknown,
    actor: Actor,
  ) {
    if (
      typeof host !== 'string' ||
      host.length > 253 ||
      !/^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(host) ||
      typeof username !== 'string' ||
      !username.length ||
      username.length > 320 ||
      /[\r\n\0]/.test(username) ||
      typeof password !== 'string' ||
      !password.length ||
      password.length > 4096 ||
      password.includes('\0')
    )
      throw new BadRequestException('SMTP_CREDENTIAL_INPUT_INVALID');
    const boundHost = host.toLowerCase();
    const encryptedPassword = encryptSecuritySecret(
      password,
      `smtp:${boundHost}:${username}`,
    );
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 8)::text`;
      const current = await tx.systemConfiguration.findUnique({
        where: { section: 'mail' },
      });
      const value = upgradeConfiguration(
        'mail',
        current?.value ?? DEFAULT_CONFIGURATION.mail,
      );
      if (value.host.toLowerCase() !== boundHost || value.username !== username)
        throw new BadRequestException('SMTP_CONFIGURATION_CHANGED');
      await tx.panelMailCredential.upsert({
        where: { id: 1 },
        create: { id: 1, host: boundHost, username, encryptedPassword },
        update: { host: boundHost, username, encryptedPassword },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          action: 'SYSTEM_CONFIGURATION_UPDATED',
          targetType: 'PANEL_SETTING',
          targetId: 'mail',
          metadata: { section: 'mail', credentialChanged: true },
        },
      });
    });
    return { configured: true, source: 'stored' as const };
  }
  async remove(actor: Actor) {
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 8)::text`;
      const removed = await tx.panelMailCredential.deleteMany({
        where: { id: 1 },
      });
      if (removed.count)
        await tx.adminAuditLog.create({
          data: {
            actorId: actor.id,
            action: 'SYSTEM_CONFIGURATION_UPDATED',
            targetType: 'PANEL_SETTING',
            targetId: 'mail',
            metadata: { section: 'mail', credentialRemoved: true },
          },
        });
    });
    return { removed: true };
  }
}
