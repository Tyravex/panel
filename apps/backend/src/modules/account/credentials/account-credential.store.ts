import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  AccountApiKey,
  AccountApiScope,
  AccountSshKey,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { apiCredentialId, equalHash, hashCredential } from './credential-input';
import { sshPublicKey } from './ssh-public-key';

export interface ApiPrincipal {
  id: string;
  userId: number;
  scopes: AccountApiScope[];
  serviceIds: string[];
}
type ApiRow = ApiPrincipal & {
  label: string;
  prefix: string;
  secretHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
};
type SshRow = {
  id: string;
  label: string;
  publicKey: string;
  fingerprint: string;
  createdAt: Date;
  lastUsedAt: Date | null;
};
@Injectable()
export class AccountCredentialStore {
  constructor(private readonly prisma: PrismaService) {}
  async available(
    table: 'AccountApiKey' | 'AccountSshKey' | 'AccountEmailChange',
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const rows = await db.$queryRaw<
      { ready: boolean }[]
    >`SELECT to_regclass(${`public."${table}"`}) IS NOT NULL AS ready`;
    return rows[0]?.ready === true;
  }
  async apiKeys(userId: number) {
    const available = await this.available('AccountApiKey');
    const rows = available
      ? await this.prisma.$queryRaw<
          ApiRow[]
        >`SELECT "id","label","prefix","scopes","serviceIds","createdAt","expiresAt","lastUsedAt","revokedAt" FROM "AccountApiKey" WHERE "userId"=${userId} ORDER BY "createdAt" DESC LIMIT 100`
      : [];
    return {
      available,
      items: rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
        revokedAt: row.revokedAt?.toISOString() ?? null,
      })) as AccountApiKey[],
    };
  }
  async sshKeys(userId: number) {
    const available = await this.available('AccountSshKey');
    const rows = available
      ? await this.prisma.$queryRaw<
          SshRow[]
        >`SELECT "id","label","publicKey","fingerprint","createdAt","lastUsedAt" FROM "AccountSshKey" WHERE "userId"=${userId} AND "revokedAt" IS NULL ORDER BY "createdAt" DESC LIMIT 20`
      : [];
    return {
      available,
      items: rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      })) as AccountSshKey[],
    };
  }
  async authenticate(token: string): Promise<ApiPrincipal> {
    const id = apiCredentialId(token);
    if (!id || !(await this.available('AccountApiKey')))
      throw new UnauthorizedException('ACCOUNT_API_KEY_INVALID');
    const rows = await this.prisma.$queryRaw<
      ApiRow[]
    >`SELECT k.* FROM "AccountApiKey" k JOIN "User" u ON u."id"=k."userId" WHERE k."id"=${id}::uuid AND u."isActive"=true`;
    const row = rows[0];
    if (
      !row ||
      row.revokedAt ||
      row.expiresAt <= new Date() ||
      !equalHash(hashCredential(token), row.secretHash)
    )
      throw new UnauthorizedException('ACCOUNT_API_KEY_INVALID');
    const changed = await this.prisma
      .$executeRaw`UPDATE "AccountApiKey" SET "lastUsedAt"=CURRENT_TIMESTAMP WHERE "id"=${id}::uuid AND "revokedAt" IS NULL AND "expiresAt">CURRENT_TIMESTAMP AND ("lastUsedAt" IS NULL OR "lastUsedAt"<CURRENT_TIMESTAMP-INTERVAL '1 minute')`;
    // Throttled timestamps are telemetry; authorization is read fresh on every request.
    void changed;
    return {
      id: row.id,
      userId: row.userId,
      scopes: row.scopes,
      serviceIds: row.serviceIds,
    };
  }
  async matchesSshKey(
    userId: number,
    publicKey: string,
    db: Prisma.TransactionClient,
  ) {
    if (!(await this.available('AccountSshKey', db))) return false;
    const key = sshPublicKey(publicKey);
    const rows = await db.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "AccountSshKey" WHERE "userId"=${userId} AND "fingerprint"=${key.fingerprint} AND "publicKey"=${key.publicKey} AND "revokedAt" IS NULL FOR UPDATE`;
    if (!rows[0]) return false;
    await db.$executeRaw`UPDATE "AccountSshKey" SET "lastUsedAt"=CURRENT_TIMESTAMP WHERE "id"=${rows[0].id}::uuid AND ("lastUsedAt" IS NULL OR "lastUsedAt"<CURRENT_TIMESTAMP-INTERVAL '1 minute')`;
    return true;
  }
}
