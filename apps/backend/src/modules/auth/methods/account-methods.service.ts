import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AccountLoginMethods } from '@shared/types';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { MethodSettingsService } from './method-settings.service';
@Injectable()
export class AccountMethodsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: MethodSettingsService,
    private readonly plugins: PluginRuntimeService,
  ) {}
  async providers() {
    const available = await this.plugins.authenticationProviders();
    return Promise.all(
      available.map(async ({ id, provider }) => {
        const config = await provider.configuration();
        return {
          id,
          name: provider.name,
          enabled: config.enabled,
          ready:
            config.keyReady &&
            config.hasSecret &&
            !!config.clientId &&
            !!config.redirectUri,
        };
      }),
    );
  }
  async list(userId: number): Promise<AccountLoginMethods> {
    try {
      return await this.credentials(userId);
    } catch (error) {
      // Older deployments keep the existing profile usable until the host migration is approved.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2021'
      ) {
        const settings = await this.settings.read();
        if (!settings.ready)
          return { settings, providers: [], passkeys: [], identities: [] };
      }
      throw error;
    }
  }
  private async credentials(userId: number): Promise<AccountLoginMethods> {
    const [settings, providers, passkeys, identities] = await Promise.all([
      this.settings.read(),
      this.providers(),
      this.prisma.userPasskey.findMany({
        where: { userId },
        select: { id: true, name: true, createdAt: true, lastUsedAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.userExternalIdentity.findMany({
        where: { userId },
        select: { id: true, providerId: true, label: true, createdAt: true },
      }),
    ]);
    return {
      settings,
      providers,
      passkeys: passkeys.map((key) => ({
        ...key,
        createdAt: key.createdAt.toISOString(),
        lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
      })),
      identities: identities.map((identity) => ({
        ...identity,
        createdAt: identity.createdAt.toISOString(),
      })),
    };
  }
  async remove(userId: number, kind: string, id: string) {
    if (
      !['passkeys', 'identities'].includes(kind) ||
      !/^[0-9a-f-]{36}$/i.test(id)
    )
      throw new BadRequestException('LOGIN_METHOD_INPUT_INVALID');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { password: true, isActive: true },
      });
      if (!user?.isActive) throw new UnauthorizedException();
      // Local password login remains available. Do not remove the last usable method in passwordless accounts.
      if (!user.password)
        throw new BadRequestException('LOGIN_LAST_METHOD_REQUIRED');
      const result =
        kind === 'passkeys'
          ? await tx.userPasskey.deleteMany({ where: { id, userId } })
          : await tx.userExternalIdentity.deleteMany({ where: { id, userId } });
      if (result.count !== 1)
        throw new BadRequestException('LOGIN_METHOD_NOT_FOUND');
      await tx.adminAuditLog.create({
        data: {
          actorId: userId,
          action: 'ACCOUNT_LOGIN_METHOD_REMOVED',
          targetType: 'USER',
          targetId: String(userId),
          metadata: { kind },
        },
      });
      return { success: true };
    });
  }
}
