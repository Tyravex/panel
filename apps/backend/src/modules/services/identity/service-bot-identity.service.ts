import {
  Injectable,
  NotFoundException,
  Optional,
  type OnModuleDestroy,
} from '@nestjs/common';
import { parse } from 'dotenv';
import type { BotIdentityMetadata, BotIdentitySelection } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { decryptServiceEnvironment } from '../configuration/service-environment.crypto';
import { ServiceWorkspaceBroker } from '../workspace/service-workspace.broker';
import { fetchBotIdentity } from './bot-identity.remote';
import { BotIdentityCache, type BotIdentityResult } from './bot-identity.cache';
import { resolveServiceAccess } from '../access/service-access.service';
import { assertDeferredServiceActor } from '../access/deferred-actor.policy';
import {
  botIdentityRevision,
  botIdentityServicePrefix,
} from './bot-identity.context';
@Injectable()
export class ServiceBotIdentityService implements OnModuleDestroy {
  private readonly cache = new BotIdentityCache();
  private readonly stopInvalidation?: () => void;
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly workspace?: ServiceWorkspaceBroker,
  ) {
    this.stopInvalidation = this.workspace?.onInvalidated?.((id) => {
      const prefix = botIdentityServicePrefix(id);
      this.cache.invalidate((key) => key.startsWith(prefix));
    });
  }
  onModuleDestroy() {
    this.stopInvalidation?.();
    this.cache.clear();
  }
  async resolve(
    actorId: number,
    serviceId: string,
    selection: BotIdentitySelection = { source: 'auto' },
    refresh = false,
  ): Promise<BotIdentityResult> {
    // Public identity is derived server-side; secret values never leave this service.
    await this.authorize(actorId, serviceId);
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId },
      select: {
        id: true,
        userId: true,
        installStatus: true,
        updatedAt: true,
        category: { select: { key: true } },
        eggConfiguration: {
          select: { updatedAt: true, environmentEncrypted: true },
        },
      },
    });
    if (!service) throw new NotFoundException('Service not found');
    if (service.installStatus !== 'INSTALLED')
      return { status: 'NOT_INSTALLED', identity: null };
    const platform =
      service.category.key === 'discord_bot'
        ? 'discord'
        : service.category.key === 'telegram_bot'
          ? 'telegram'
          : null;
    if (!platform) return { status: 'NOT_BOT', identity: null };
    const revision = botIdentityRevision(service);
    const key = JSON.stringify([
      serviceId,
      actorId,
      revision,
      selection.source,
      selection.key ?? '',
    ]);
    const result = await this.cache.resolve(
      key,
      async () => {
        try {
          if (!(await this.current(actorId, serviceId, revision))) {
            this.cache.invalidate((entry) => entry === key);
            return { status: 'PENDING', identity: null, refreshing: true };
          }
          const loaded = await this.load(
            service.userId!,
            serviceId,
            platform,
            decryptServiceEnvironment(
              service.id,
              service.eggConfiguration?.environmentEncrypted,
            ),
            selection,
          );
          if (!(await this.current(actorId, serviceId, revision))) {
            this.cache.invalidate((entry) => entry === key);
            return { status: 'PENDING', identity: null, refreshing: true };
          }
          return loaded;
        } catch (error) {
          // A revoked actor or changed configuration must never publish an old result.
          this.cache.invalidate((entry) => entry === key);
          throw error;
        }
      },
      refresh,
    );
    if (
      !(await this.current(actorId, serviceId, revision)) ||
      !this.cache.isCurrentResult(key, result)
    ) {
      this.cache.invalidate((entry) => entry === key);
      return { status: 'PENDING', identity: null, refreshing: true };
    }
    return result;
  }
  private async authorize(actorId: number, serviceId: string) {
    await Promise.all([
      assertDeferredServiceActor(this.prisma, actorId),
      resolveServiceAccess(
        this.prisma,
        actorId,
        serviceId,
        'service:appearance:view',
      ),
    ]);
  }
  private async current(actorId: number, serviceId: string, revision: string) {
    await this.authorize(actorId, serviceId);
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId },
      select: {
        userId: true,
        installStatus: true,
        updatedAt: true,
        category: { select: { key: true } },
        eggConfiguration: { select: { updatedAt: true } },
      },
    });
    return !!service && botIdentityRevision(service) === revision;
  }
  private async load(
    actorId: number,
    serviceId: string,
    platform: 'discord' | 'telegram',
    panel: Record<string, string>,
    selection: BotIdentitySelection,
  ): Promise<BotIdentityResult> {
    const names = selection.key
      ? [selection.key]
      : platform === 'discord'
        ? ['DISCORD_TOKEN', 'DISCORD_BOT_TOKEN', 'BOT_TOKEN', 'TOKEN']
        : ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_TOKEN', 'BOT_TOKEN', 'TOKEN'];
    let file: Record<string, string> = {},
      fileUnavailable = false;
    if (selection.source !== 'panel' && this.workspace) {
      try {
        const value: unknown = await this.workspace.execute(
          actorId,
          serviceId,
          'files.read',
          { path: '/.env' },
        );
        if (
          !value ||
          typeof value !== 'object' ||
          !('contentBase64' in value) ||
          typeof value.contentBase64 !== 'string' ||
          value.contentBase64.length > 88000
        )
          throw new Error('SOURCE_UNAVAILABLE');
        const bytes = Buffer.from(value.contentBase64, 'base64');
        if (bytes.length > 65536 || bytes.includes(0))
          throw new Error('SOURCE_UNAVAILABLE');
        file = parse(bytes);
      } catch {
        fileUnavailable = true;
      }
    } else if (selection.source === 'file') fileUnavailable = true;
    const records =
      selection.source === 'panel'
        ? [panel]
        : selection.source === 'file'
          ? [file]
          : [panel, file];
    const tokens = [
      ...new Set(
        records.flatMap((values) =>
          names
            .map((name) => values[name])
            .filter((value) => typeof value === 'string' && value.length > 0),
        ),
      ),
    ];
    if (tokens.length > 1) return { status: 'TOKEN_AMBIGUOUS', identity: null };
    if (!tokens.length)
      return {
        status: fileUnavailable ? 'SOURCE_UNAVAILABLE' : 'TOKEN_MISSING',
        identity: null,
      };
    try {
      const identity = await fetchBotIdentity(platform, tokens[0]);
      return { status: identity.avatar ? 'READY' : 'NO_AVATAR', identity };
    } catch {
      return { status: 'REMOTE_UNAVAILABLE', identity: null };
    }
  }
  metadata(result: BotIdentityResult): BotIdentityMetadata {
    return {
      status: result.status,
      avatarVersion: result.identity?.version ?? null,
      ...(result.stale ? { stale: true } : {}),
      ...(result.refreshing ? { refreshing: true } : {}),
      ...(result.observedAt !== undefined
        ? { observedAt: new Date(result.observedAt).toISOString() }
        : {}),
      ...(result.identity
        ? { name: result.identity.name, platform: result.identity.platform }
        : {}),
    };
  }
  async get(actorId: number, serviceId: string) {
    return (await this.resolve(actorId, serviceId)).identity;
  }
}
