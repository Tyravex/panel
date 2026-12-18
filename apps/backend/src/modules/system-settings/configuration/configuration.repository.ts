import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isDeepStrictEqual } from 'node:util';
import {
  CONFIGURATION_SECTIONS,
  DEFAULT_CONFIGURATION,
  validateConfiguration,
  upgradeConfiguration,
  type ConfigurationSection,
  type ConfigurationRecord,
  type ConfigurationValues,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { PanelUpdateHostChannel } from '@/modules/panel-updates/execution/host-channel';
import { validateAlertReferences } from '../alerts/policy/alert-reference-validation';

@Injectable()
export class ConfigurationRepository {
  private readonly cache = new Map<
    ConfigurationSection,
    { until: number; value: ConfigurationRecord }
  >();
  private readonly pending = new Map<
    ConfigurationSection,
    Promise<ConfigurationRecord>
  >();
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly updater?: PanelUpdateHostChannel,
  ) {}
  async read<K extends ConfigurationSection>(
    section: K,
  ): Promise<ConfigurationRecord<K>> {
    const cached = this.cache.get(section);
    if (cached && cached.until > Date.now())
      return cached.value as ConfigurationRecord<K>;
    let request = this.pending.get(section);
    if (!request) {
      request = this.load(section).finally(() => this.pending.delete(section));
      this.pending.set(section, request);
    }
    return request as Promise<ConfigurationRecord<K>>;
  }
  private async load<K extends ConfigurationSection>(
    section: K,
  ): Promise<ConfigurationRecord<K>> {
    try {
      const row = await this.prisma.systemConfiguration.findUnique({
        where: { section },
      });
      const value = {
        section,
        value: row
          ? upgradeConfiguration(section, row.value)
          : structuredClone(DEFAULT_CONFIGURATION[section]),
        version: row?.version ?? 0,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      };
      this.cache.set(section, { value, until: Date.now() + 1000 });
      return value;
    } catch (error) {
      // Runtime remains compatible while an additive configuration migration is pending.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2021'
      )
        return {
          section,
          value: structuredClone(DEFAULT_CONFIGURATION[section]),
          version: 0,
          updatedAt: null,
        };
      throw new ServiceUnavailableException('CONFIGURATION_UNAVAILABLE');
    }
  }
  async save(
    section: ConfigurationSection,
    raw: unknown,
    expectedVersion: number,
    actor: { id: number; username: string },
  ) {
    let value: ConfigurationValues[ConfigurationSection];
    try {
      value = validateConfiguration(section, raw);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'INVALID_CONFIGURATION',
      );
    }
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0)
      throw new BadRequestException('INVALID_CONFIGURATION_VERSION');
    if (
      section === 'updates' &&
      ((value as ConfigurationValues['updates']).automaticDownload ||
        (value as ConfigurationValues['updates']).automaticInstall) &&
      !this.updater?.status().available
    )
      throw new BadRequestException('PANEL_UPDATE_EXECUTOR_UNAVAILABLE');
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 8)::text`;
      const current = await tx.systemConfiguration.findUnique({
        where: { section },
      });
      if ((current?.version ?? 0) !== expectedVersion)
        throw new ConflictException('CONFIGURATION_CONFLICT');
      if (
        section === 'alerts' &&
        (value as ConfigurationValues['alerts']).management
      )
        await validateAlertReferences(
          tx,
          (value as ConfigurationValues['alerts']).management!,
        );
      const previous = current
        ? upgradeConfiguration(section, current.value)
        : DEFAULT_CONFIGURATION[section];
      // Cross-section dependencies share the configuration lock with both saves.
      if (
        section === 'security' &&
        (value as ConfigurationValues['security'])
          .requireVerifiedEmailForInstall
      ) {
        const mail = await tx.systemConfiguration.findUnique({
          where: { section: 'mail' },
        });
        if (
          !upgradeConfiguration(
            'mail',
            mail?.value ?? DEFAULT_CONFIGURATION.mail,
          ).enabled
        )
          throw new BadRequestException('MAIL_ENABLE_REQUIRED');
      }
      if (
        section === 'mail' &&
        !(value as ConfigurationValues['mail']).enabled
      ) {
        const security = await tx.systemConfiguration.findUnique({
          where: { section: 'security' },
        });
        if (
          upgradeConfiguration(
            'security',
            security?.value ?? DEFAULT_CONFIGURATION.security,
          ).requireVerifiedEmailForInstall
        )
          throw new BadRequestException('EMAIL_POLICY_ENABLED');
      }
      if (section === 'security') {
        const next = value as ConfigurationValues['security'];
        const before = previous as unknown as ConfigurationValues['security'];
        // Unrelated policy edits cannot restart an administrator's MFA grace period.
        next.mfaRequiredSince = next.requireAdminMfa
          ? before.requireAdminMfa
            ? (before.mfaRequiredSince ??
              current?.updatedAt.toISOString() ??
              new Date().toISOString())
            : new Date().toISOString()
          : null;
        if (next.absoluteLifetimeHours < before.absoluteLifetimeHours) {
          // Tightening is permanent for existing sessions; a later policy extension cannot revive them.
          await tx.$executeRaw`UPDATE "Session" SET "expiresAt"=LEAST("expiresAt", "createdAt" + ${next.absoluteLifetimeHours} * INTERVAL '1 hour') WHERE "revokedAt" IS NULL`;
        }
      }
      if (isDeepStrictEqual(previous, value))
        return {
          section,
          value,
          version: current?.version ?? 0,
          updatedAt: current?.updatedAt.toISOString() ?? null,
        };
      const version = expectedVersion + 1;
      const row = await tx.systemConfiguration.upsert({
        where: { section },
        create: {
          section,
          value: value as unknown as Prisma.InputJsonObject,
          version,
        },
        update: { value: value as unknown as Prisma.InputJsonObject, version },
      });
      await tx.configurationRevision.create({
        data: {
          section,
          version,
          value: value as unknown as Prisma.InputJsonObject,
          actorId: actor.id,
          actorName: actor.username.slice(0, 100),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          action: 'SYSTEM_CONFIGURATION_UPDATED',
          targetType: 'PANEL_SETTING',
          targetId: section,
          metadata: {
            section,
            version,
            previous,
            next: value,
          } as unknown as Prisma.InputJsonObject,
        },
      });
      return {
        section,
        value,
        version,
        updatedAt: row.updatedAt.toISOString(),
      };
    });
    this.cache.delete(section);
    return result;
  }
  async history(section: ConfigurationSection, page = 1) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('INVALID_PAGE');
    return this.prisma.configurationRevision.findMany({
      where: { section },
      orderBy: { version: 'desc' },
      take: 20,
      skip: (page - 1) * 20,
      select: {
        id: true,
        section: true,
        version: true,
        value: true,
        actorName: true,
        createdAt: true,
      },
    });
  }
  async export(sections: ConfigurationSection[]) {
    return {
      format: 'tyravex.settings.v1' as const,
      exportedAt: new Date().toISOString(),
      sections: Object.fromEntries(
        await Promise.all(
          sections.map(async (section) => [
            section,
            (await this.read(section)).value as unknown,
          ]),
        ),
      ) as Record<string, unknown>,
    };
  }
  clearCache() {
    for (const section of CONFIGURATION_SECTIONS) this.cache.delete(section);
  }
}
