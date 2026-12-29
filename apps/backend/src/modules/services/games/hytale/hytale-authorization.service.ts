import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  HYTALE_EGG_KEY,
  type HytaleAuthorizationPurpose,
  type HytaleAuthorizationStatus,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import {
  encryptServiceEnvironment,
  decryptServiceEnvironment,
} from '../../configuration/service-environment.crypto';
import {
  checkedHytaleTokens,
  HytaleOAuthClient,
  validHytaleToken,
} from './hytale-oauth.client';
import { assertSoftwareIdle } from '../../software/operations/software-reservation';
import { assertScheduleReservation } from '@/modules/service-schedules/schedule-reservation';

type Tx = Prisma.TransactionClient;
export function hytalePurpose(value: string): HytaleAuthorizationPurpose {
  if (value !== 'download' && value !== 'server')
    throw new BadRequestException('HYTALE_PURPOSE_INVALID');
  return value;
}
const context = (id: string, purpose: string) => `hytale:${purpose}:${id}`;

@Injectable()
export class HytaleAuthorizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly oauth: HytaleOAuthClient,
  ) {}
  private async owned(tx: Tx, actorId: number, id: string, lock = false) {
    if (lock)
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${id} FOR UPDATE`;
    const service = await tx.service.findUnique({
      where: { id },
      include: { egg: true },
    });
    if (!service) throw new NotFoundException('Service not found');
    // Shared service permissions never authorize linking someone else's external account.
    if (service.userId !== actorId)
      throw new ForbiddenException('HYTALE_OWNER_REQUIRED');
    if (service.egg?.key !== HYTALE_EGG_KEY)
      throw new BadRequestException('HYTALE_EGG_REQUIRED');
    return service;
  }
  async status(actorId: number, id: string) {
    await this.owned(this.prisma, actorId, id);
    const rows = await this.prisma.serviceGameAuthorization.findMany({
      where: { serviceId: id, ownerUserId: actorId },
    });
    const result = (['download', 'server'] as const).map((purpose) =>
      this.present(
        purpose,
        rows.find((row) => row.purpose === purpose),
      ),
    );
    const server = rows.find((row) => row.purpose === 'server');
    if (server?.credentialsEncrypted && !result[1].connected) {
      const tokens = decryptServiceEnvironment(
        context(id, 'server'),
        server.credentialsEncrypted,
      );
      if (Number(tokens.expiresAt) > Date.now() + 30000)
        result[1].profiles = this.checkedProfiles(
          await this.oauth.profiles(tokens.accessToken),
        );
    }
    return result;
  }
  private present(
    purpose: HytaleAuthorizationPurpose,
    row?: Awaited<ReturnType<Tx['serviceGameAuthorization']['findFirst']>>,
  ): HytaleAuthorizationStatus {
    const credentials = decryptServiceEnvironment(
      context(row?.serviceId ?? '', purpose),
      row?.credentialsEncrypted,
    );
    const flow = decryptServiceEnvironment(
      context(row?.serviceId ?? '', purpose),
      row?.flowEncrypted,
    );
    return {
      purpose,
      connected:
        !!credentials.refreshToken &&
        (purpose === 'download' || !!credentials.profileId),
      ...(credentials.username ? { username: credentials.username } : {}),
      ...(row?.flowExpiresAt && row.flowExpiresAt.getTime() > Date.now()
        ? {
            pending: {
              userCode: flow.userCode,
              verificationUri: flow.verificationUri,
              expiresAt: row.flowExpiresAt.toISOString(),
              intervalSeconds: Number(flow.interval) || 5,
            },
          }
        : {}),
    };
  }
  async begin(
    actorId: number,
    id: string,
    purpose: HytaleAuthorizationPurpose,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.owned(tx, actorId, id, true);
        await this.idle(tx, id);
        const current = await tx.serviceGameAuthorization.findUnique({
          where: { serviceId_purpose: { serviceId: id, purpose } },
        });
        if (
          current?.ownerUserId === actorId &&
          current.flowExpiresAt &&
          current.flowExpiresAt > new Date()
        )
          return this.present(purpose, current);
        const flow = await this.oauth.begin(purpose);
        const row = await tx.serviceGameAuthorization.upsert({
          where: { serviceId_purpose: { serviceId: id, purpose } },
          create: {
            serviceId: id,
            purpose,
            ownerUserId: actorId,
            flowEncrypted: encryptServiceEnvironment(context(id, purpose), {
              deviceCode: flow.deviceCode,
              userCode: flow.userCode,
              verificationUri: flow.verificationUri,
              interval: String(flow.interval),
            }),
            flowExpiresAt: flow.expiresAt,
            pollAfter: new Date(Date.now() + flow.interval * 1000),
          },
          update: {
            ownerUserId: actorId,
            credentialsEncrypted: null,
            flowEncrypted: encryptServiceEnvironment(context(id, purpose), {
              deviceCode: flow.deviceCode,
              userCode: flow.userCode,
              verificationUri: flow.verificationUri,
              interval: String(flow.interval),
            }),
            flowExpiresAt: flow.expiresAt,
            pollAfter: new Date(Date.now() + flow.interval * 1000),
          },
        });
        return this.present(purpose, row);
      },
      { timeout: 15000 },
    );
  }
  async poll(actorId: number, id: string, purpose: HytaleAuthorizationPurpose) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.owned(tx, actorId, id, true);
        const row = await tx.serviceGameAuthorization.findUnique({
          where: { serviceId_purpose: { serviceId: id, purpose } },
        });
        if (!row || row.ownerUserId !== actorId)
          throw new NotFoundException('HYTALE_AUTHORIZATION_REQUIRED');
        if (row.credentialsEncrypted) return this.present(purpose, row);
        if (!row.flowExpiresAt || row.flowExpiresAt <= new Date())
          throw new ConflictException('HYTALE_CODE_EXPIRED');
        if (row.pollAfter && row.pollAfter > new Date())
          return this.present(purpose, row);
        const flow = decryptServiceEnvironment(
          context(id, purpose),
          row.flowEncrypted,
        );
        const result = await this.oauth.poll(purpose, flow.deviceCode);
        if (
          result.error === 'authorization_pending' ||
          result.error === 'slow_down'
        ) {
          const interval = Math.min(
            60,
            Number(flow.interval) + (result.error === 'slow_down' ? 5 : 0),
          );
          const updated = await tx.serviceGameAuthorization.update({
            where: { serviceId_purpose: { serviceId: id, purpose } },
            data: {
              pollAfter: new Date(Date.now() + interval * 1000),
              flowEncrypted: encryptServiceEnvironment(context(id, purpose), {
                ...flow,
                interval: String(interval),
              }),
            },
          });
          return this.present(purpose, updated);
        }
        if (result.error)
          throw new ConflictException(
            result.error === 'access_denied'
              ? 'HYTALE_AUTHORIZATION_DENIED'
              : 'HYTALE_CODE_EXPIRED',
          );
        const tokens: Record<string, string> = checkedHytaleTokens(result);
        // Persist the one-time token exchange before requesting profiles in a separate step.
        const updated = await tx.serviceGameAuthorization.update({
          where: { serviceId_purpose: { serviceId: id, purpose } },
          data: {
            credentialsEncrypted: encryptServiceEnvironment(
              context(id, purpose),
              tokens,
            ),
            flowEncrypted: null,
            flowExpiresAt: null,
            pollAfter: null,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'SERVICE_GAME_ACCOUNT_CONNECTED',
            targetType: 'SERVICE',
            targetId: id,
            metadata: { provider: 'hytale', purpose },
          },
        });
        return this.present(purpose, updated);
      },
      { timeout: 25000 },
    );
  }
  private checkedProfiles(
    data: Record<string, unknown>,
  ): { uuid: string; username: string }[] {
    if (
      !Array.isArray(data.profiles) ||
      data.profiles.length < 1 ||
      data.profiles.length > 100
    )
      throw new BadRequestException('HYTALE_PROVIDER_INVALID');
    return data.profiles.map((value) => {
      if (!value || typeof value !== 'object')
        throw new BadRequestException('HYTALE_PROVIDER_INVALID');
      const profile = value as Record<string, unknown>;
      if (
        typeof profile.uuid !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(profile.uuid) ||
        typeof profile.username !== 'string' ||
        !profile.username ||
        profile.username.length > 64
      )
        throw new BadRequestException('HYTALE_PROVIDER_INVALID');
      return { uuid: profile.uuid, username: profile.username };
    });
  }
  async selectProfile(actorId: number, id: string, uuid: unknown) {
    if (typeof uuid !== 'string' || !/^[a-f0-9-]{36}$/i.test(uuid))
      throw new BadRequestException('HYTALE_PROFILE_INVALID');
    return this.prisma.$transaction(
      async (tx) => {
        await this.owned(tx, actorId, id, true);
        await this.idle(tx, id);
        const row = await tx.serviceGameAuthorization.findUnique({
          where: { serviceId_purpose: { serviceId: id, purpose: 'server' } },
        });
        if (!row?.credentialsEncrypted || row.ownerUserId !== actorId)
          throw new ForbiddenException('HYTALE_AUTHORIZATION_REQUIRED');
        const tokens = decryptServiceEnvironment(
          context(id, 'server'),
          row.credentialsEncrypted,
        );
        if (Number(tokens.expiresAt) <= Date.now() + 30000)
          throw new ConflictException('HYTALE_REAUTHORIZE_REQUIRED');
        const profile = this.checkedProfiles(
          await this.oauth.profiles(tokens.accessToken),
        ).find((profile) => profile.uuid === uuid);
        if (!profile) throw new ForbiddenException('HYTALE_PROFILE_INVALID');
        const updated = await tx.serviceGameAuthorization.update({
          where: { serviceId_purpose: { serviceId: id, purpose: 'server' } },
          data: {
            credentialsEncrypted: encryptServiceEnvironment(
              context(id, 'server'),
              {
                ...tokens,
                profileId: profile.uuid,
                username: profile.username,
              },
            ),
          },
        });
        return this.present('server', updated);
      },
      { timeout: 15000 },
    );
  }
  async disconnect(
    actorId: number,
    id: string,
    purpose: HytaleAuthorizationPurpose,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.owned(tx, actorId, id, true);
      await this.idle(tx, id);
      await tx.serviceGameAuthorization.deleteMany({
        where: { serviceId: id, purpose, ownerUserId: actorId },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_GAME_ACCOUNT_DISCONNECTED',
          targetType: 'SERVICE',
          targetId: id,
          metadata: { provider: 'hytale', purpose },
        },
      });
      return { disconnected: true };
    });
  }
  private async idle(tx: Tx, id: string) {
    await assertSoftwareIdle(tx, id);
    await assertScheduleReservation(tx, id);
    if (
      await tx.job.findFirst({
        where: {
          serviceId: id,
          status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
        },
        select: { id: true },
      })
    )
      throw new ConflictException('SERVICE_OPERATION_ACTIVE');
  }
  /** Called after validating the exact agent command/session under the service lock. No tokens enter snapshots. */
  async environment(
    tx: Tx,
    id: string,
    ownerId: number | null,
    installing: boolean,
  ) {
    const purpose = installing ? 'download' : 'server';
    const row = await tx.serviceGameAuthorization.findUnique({
      where: { serviceId_purpose: { serviceId: id, purpose } },
    });
    if (!row || row.ownerUserId !== ownerId || !row.credentialsEncrypted)
      throw new ConflictException('HYTALE_AUTHORIZATION_REQUIRED');
    let tokens = decryptServiceEnvironment(
      context(id, purpose),
      row.credentialsEncrypted,
    );
    if (
      Number(tokens.expiresAt) <
      Date.now() + (installing ? 2100000 : 120000)
    ) {
      tokens = {
        ...tokens,
        ...checkedHytaleTokens(
          await this.oauth.refresh(purpose, tokens.refreshToken),
        ),
      };
      await tx.serviceGameAuthorization.update({
        where: { serviceId_purpose: { serviceId: id, purpose } },
        data: {
          credentialsEncrypted: encryptServiceEnvironment(
            context(id, purpose),
            tokens,
          ),
        },
      });
    }
    if (installing) {
      // The panel remains the sole refresh-token owner. A bounded installer receives a fresh access token only.
      if (Number(tokens.expiresAt) < Date.now() + 1800000)
        throw new ConflictException('HYTALE_SESSION_TOO_SHORT');
      return {
        HYTALE_DOWNLOAD_CREDENTIALS: JSON.stringify({
          access_token: tokens.accessToken,
          expires_at: Math.floor(Number(tokens.expiresAt) / 1000),
        }),
      };
    }
    if (!tokens.profileId)
      throw new ConflictException('HYTALE_PROFILE_REQUIRED');
    const session = await this.oauth.session(
      tokens.accessToken,
      tokens.profileId,
    );
    if (
      !validHytaleToken(session.sessionToken) ||
      !validHytaleToken(session.identityToken)
    )
      throw new BadRequestException('HYTALE_PROVIDER_INVALID');
    return {
      HYTALE_SERVER_SESSION_TOKEN: session.sessionToken,
      HYTALE_SERVER_IDENTITY_TOKEN: session.identityToken,
    };
  }
}
