import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LoginMethodSettings } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { methodOrigin } from './method-policy';
@Injectable()
export class MethodSettingsService {
  constructor(private readonly prisma: PrismaService) {}
  async read(): Promise<LoginMethodSettings> {
    let origin: string | null = null,
      rpId: string | null = null;
    try {
      ({ origin, rpId } = methodOrigin());
    } catch {
      /* Configuration readiness is visible to the administrator. */
    }
    try {
      const row = await this.prisma.authenticationMethodSettings.findUnique({
        where: { id: 1 },
      });
      return {
        enabled: row?.passkeysEnabled ?? false,
        version: row?.version ?? 0,
        origin,
        rpId,
        ready: !!origin,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2021'
      )
        return { enabled: false, version: 0, origin, rpId, ready: false };
      throw error;
    }
  }
  async requireEnabled() {
    const settings = await this.read();
    if (!settings.enabled || !settings.ready)
      throw new ServiceUnavailableException('PASSKEYS_UNAVAILABLE');
    return methodOrigin();
  }
  async save(actorId: number, enabled: unknown, version: unknown) {
    if (
      typeof enabled !== 'boolean' ||
      !Number.isSafeInteger(version) ||
      (version as number) < 0
    )
      throw new BadRequestException('LOGIN_METHOD_INPUT_INVALID');
    if (enabled) methodOrigin();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847291,1)::text`;
      const row = await tx.authenticationMethodSettings.findUnique({
        where: { id: 1 },
      });
      if ((row?.version ?? 0) !== version)
        throw new ConflictException('LOGIN_METHOD_CONFLICT');
      await tx.authenticationMethodSettings.upsert({
        where: { id: 1 },
        create: { id: 1, passkeysEnabled: enabled, version: 1 },
        update: { passkeysEnabled: enabled, version: { increment: 1 } },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'LOGIN_METHOD_POLICY_UPDATED',
          targetType: 'SYSTEM',
          targetId: 'authentication-methods',
          metadata: { enabled },
        },
      });
      return { success: true };
    });
  }
}
