import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { MfaService } from '@/modules/auth/security/mfa.service';
import { ServiceAccessService } from '@/modules/services/access/service-access.service';
import { AccountCredentialStore } from './account-credential.store';
import {
  apiKeyInput,
  createApiCredential,
  credentialLabel,
  record,
  isCredentialId,
} from './credential-input';
import { sshPublicKey } from './ssh-public-key';
import { userJobServiceScope } from '@/modules/jobs/job-public-projection';
import type { ServiceChoice } from '@shared/types';

export const scopePermission = (scope: string) =>
  scope === 'services:read'
    ? 'service:view'
    : scope === 'resources:read'
      ? 'service:resources:view'
      : `service:${scope}`;
@Injectable()
export class AccountCredentialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: AccountCredentialStore,
    private readonly sensitive: SensitiveActionsService,
    private readonly mfa: MfaService,
    private readonly access: ServiceAccessService,
  ) {}
  async serviceChoices(actor: number): Promise<ServiceChoice[]> {
    const rows = await this.prisma.service.findMany({
      where: userJobServiceScope(actor),
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 200,
    });
    return Promise.all(
      rows.map(async (row) => ({
        ...row,
        permissions: (await this.access.resolve(actor, row.id)).permissions,
      })),
    );
  }
  private async confirm(
    tx: Prisma.TransactionClient,
    actor: number,
    input: Record<string, unknown>,
  ) {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${actor} FOR UPDATE`;
    await this.sensitive.verifyPassword(actor, input.confirmationPassword);
    if (!(await this.mfa.consumeRecoveryProof(tx, actor, input.code)))
      throw new BadRequestException('ACCOUNT_MFA_REQUIRED');
  }
  async createApi(actor: number, input: unknown) {
    const value = apiKeyInput(input);
    if (!(await this.store.available('AccountApiKey')))
      throw new ServiceUnavailableException('ACCOUNT_MIGRATION_REQUIRED');
    const credential = createApiCredential();
    await this.prisma.$transaction(async (tx) => {
      await this.confirm(tx, actor, value);
      for (const id of value.serviceIds)
        await this.access.require(
          actor,
          id,
          ['service:view', ...value.scopes.map(scopePermission)],
          {},
          tx,
        );
      const count = await tx.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) FROM "AccountApiKey" WHERE "userId"=${actor} AND "revokedAt" IS NULL AND "expiresAt">CURRENT_TIMESTAMP`;
      if (Number(count[0]?.count) >= 20)
        throw new ConflictException('ACCOUNT_KEY_LIMIT');
      await tx.$executeRaw`INSERT INTO "AccountApiKey" ("id","userId","label","prefix","secretHash","scopes","serviceIds","expiresAt") VALUES (${credential.id}::uuid,${actor},${value.label},${credential.prefix},${credential.secretHash},${value.scopes}::text[],${value.serviceIds}::text[],${value.expiresAt})`;
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'ACCOUNT_API_KEY_CREATED',
          targetType: 'USER',
          targetId: String(actor),
          metadata: {
            credentialId: credential.id,
            scopes: value.scopes,
            services: value.serviceIds.length,
          },
        },
      });
    });
    return { token: credential.token, id: credential.id };
  }
  async createSsh(actor: number, input: unknown) {
    const value = record(input, [
      'label',
      'publicKey',
      'confirmationPassword',
      'code',
    ]);
    const label = credentialLabel(value.label),
      key = sshPublicKey(value.publicKey),
      id = randomUUID();
    if (!(await this.store.available('AccountSshKey')))
      throw new ServiceUnavailableException('ACCOUNT_MIGRATION_REQUIRED');
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.confirm(tx, actor, value);
        const count = await tx.$queryRaw<
          { count: bigint }[]
        >`SELECT count(*) FROM "AccountSshKey" WHERE "userId"=${actor} AND "revokedAt" IS NULL`;
        if (Number(count[0]?.count) >= 10)
          throw new ConflictException('ACCOUNT_KEY_LIMIT');
        await tx.$executeRaw`INSERT INTO "AccountSshKey" ("id","userId","label","publicKey","fingerprint") VALUES (${id}::uuid,${actor},${label},${key.publicKey},${key.fingerprint})`;
        await tx.adminAuditLog.create({
          data: {
            actorId: actor,
            action: 'ACCOUNT_SSH_KEY_CREATED',
            targetType: 'USER',
            targetId: String(actor),
            metadata: { credentialId: id, fingerprint: key.fingerprint },
          },
        });
      });
    } catch (error) {
      if (
        (error as { code?: string; meta?: { code?: string } }).code ===
          'P2002' ||
        (error as { meta?: { code?: string } }).meta?.code === '23505'
      )
        throw new ConflictException('ACCOUNT_SSH_KEY_DUPLICATE');
      throw error;
    }
    return { id };
  }
  async revoke(actor: number, id: string, input: unknown, kind: 'api' | 'ssh') {
    if (!isCredentialId(id))
      throw new BadRequestException('ACCOUNT_INPUT_INVALID');
    const value = record(input, ['confirmationPassword', 'code']);
    if (
      !(await this.store.available(
        kind === 'api' ? 'AccountApiKey' : 'AccountSshKey',
      ))
    )
      throw new ServiceUnavailableException('ACCOUNT_MIGRATION_REQUIRED');
    await this.prisma.$transaction(async (tx) => {
      await this.confirm(tx, actor, value);
      const changed =
        kind === 'api'
          ? await tx.$executeRaw`UPDATE "AccountApiKey" SET "revokedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}::uuid AND "userId"=${actor} AND "revokedAt" IS NULL`
          : await tx.$executeRaw`UPDATE "AccountSshKey" SET "revokedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}::uuid AND "userId"=${actor} AND "revokedAt" IS NULL`;
      if (!changed) throw new BadRequestException('ACCOUNT_KEY_NOT_FOUND');
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action:
            kind === 'api'
              ? 'ACCOUNT_API_KEY_REVOKED'
              : 'ACCOUNT_SSH_KEY_REVOKED',
          targetType: 'USER',
          targetId: String(actor),
          metadata: { credentialId: id },
        },
      });
    });
    return { revoked: true };
  }
}
