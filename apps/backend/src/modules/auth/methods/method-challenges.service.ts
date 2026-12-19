import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { tokenHash } from '../security/totp';
@Injectable()
export class MethodChallengesService {
  constructor(private readonly prisma: PrismaService) {}
  async issue(
    purpose: string,
    binding: string,
    context: Prisma.InputJsonObject,
    userId?: number,
    sessionId?: string,
    providerId?: string,
  ) {
    const token = randomBytes(32).toString('base64url');
    // Keep ceremony rows bounded; neither the browser-binding secret nor the raw proof token is stored.
    await this.prisma
      .$executeRaw`DELETE FROM "LoginMethodChallenge" WHERE id IN (SELECT id FROM "LoginMethodChallenge" WHERE "expiresAt"<now() ORDER BY "expiresAt" LIMIT 100)`;
    await this.prisma.loginMethodChallenge.create({
      data: {
        purpose,
        tokenHash: tokenHash(token),
        bindingHash: tokenHash(binding),
        context,
        userId,
        sessionId,
        providerId,
        expiresAt: new Date(Date.now() + 300_000),
      },
    });
    return token;
  }
  async inspectMfa(token: unknown, binding: string) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    const proof = await this.prisma.loginMethodChallenge.findFirst({
      where: {
        tokenHash: tokenHash(token),
        purpose: 'MFA',
        bindingHash: tokenHash(binding),
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!proof) throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    return { ...proof, context: proof.context as Prisma.JsonObject };
  }
  async consume(
    token: unknown,
    purpose: string,
    binding: string,
    userId?: number,
    sessionId?: string,
  ) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    const rows = await this.prisma.$queryRaw<
      {
        userId: number | null;
        sessionId: string | null;
        providerId: string | null;
        context: Prisma.JsonObject;
      }[]
    >(Prisma.sql`
      UPDATE "LoginMethodChallenge" SET "consumedAt"=now()
      WHERE "tokenHash"=${tokenHash(token)} AND purpose=${purpose} AND "bindingHash"=${tokenHash(binding)}
      AND "consumedAt" IS NULL AND "expiresAt">now()
      ${userId === undefined ? Prisma.empty : Prisma.sql`AND "userId"=${userId}`}
      ${sessionId === undefined ? Prisma.empty : Prisma.sql`AND "sessionId"=${sessionId}`}
      RETURNING "userId","sessionId","providerId",context`);
    if (!rows[0]) throw new UnauthorizedException('LOGIN_METHOD_EXPIRED');
    return rows[0];
  }
}
