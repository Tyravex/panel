import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { PanelMailService } from '@/modules/system-settings/mail/panel-mail.service';
import { securityKey } from '@/infrastructure/security/secret-vault';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_SEVERITIES,
  canReadAdministrativeNotifications,
  defaultAlertManagement,
  alertChannelPolicy,
  activeMaintenance,
  type NotificationMetadata,
  type NotificationAudience,
  mergeNotificationPreferences,
  validNotificationSoundPatch,
  validNotificationQuietHoursPatch,
  validNotificationCategoryOverrides,
  normalizeNotificationPreferences,
  type NotificationPreferencePatch,
  type ResolvedNotificationPreferences,
  type ServiceNotificationPreferences,
} from '@shared/types';

export function notificationPreferenceInput(
  input: unknown,
  service = false,
): NotificationPreferencePatch & { inherit?: boolean } {
  if (typeof input === 'boolean' && !service) return { showSuccess: input };
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  const body = input as Record<string, unknown>;
  if (
    !Object.keys(body).length ||
    Object.keys(body).some(
      (key) =>
        ![
          'showSuccess',
          'categories',
          'channels',
          'expectedVersion',
          'severities',
          'hideContent',
          'hideServiceName',
          'hideTechnicalDetails',
          'categoryOverrides',
          'sound',
          'quietHours',
          ...(service ? ['inherit'] : []),
        ].includes(key),
    )
  )
    throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  if (body.showSuccess !== undefined && typeof body.showSuccess !== 'boolean')
    throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  if (body.inherit !== undefined && typeof body.inherit !== 'boolean')
    throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  if (
    (body.hideServiceName !== undefined &&
      typeof body.hideServiceName !== 'boolean') ||
    (body.hideTechnicalDetails !== undefined &&
      typeof body.hideTechnicalDetails !== 'boolean') ||
    (body.categoryOverrides !== undefined &&
      !validNotificationCategoryOverrides(body.categoryOverrides)) ||
    (body.hideContent !== undefined && typeof body.hideContent !== 'boolean') ||
    (body.sound !== undefined && !validNotificationSoundPatch(body.sound)) ||
    (body.quietHours !== undefined &&
      !validNotificationQuietHoursPatch(body.quietHours))
  )
    throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  if (
    body.expectedVersion !== undefined &&
    (!Number.isSafeInteger(body.expectedVersion) ||
      (body.expectedVersion as number) < 0)
  )
    throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  for (const [field, keys] of [
    ['categories', NOTIFICATION_CATEGORIES],
    ['channels', NOTIFICATION_CHANNELS],
    ['severities', NOTIFICATION_SEVERITIES],
  ] as const) {
    const map = body[field];
    if (
      map !== undefined &&
      (!map ||
        typeof map !== 'object' ||
        Array.isArray(map) ||
        Object.entries(map).some(
          ([key, value]) =>
            !keys.includes(key as never) || typeof value !== 'boolean',
        ))
    )
      throw new BadRequestException('INVALID_NOTIFICATION_PREFERENCES');
  }
  return body;
}
function mergePreferences(
  base: ResolvedNotificationPreferences,
  patch: NotificationPreferencePatch,
): ResolvedNotificationPreferences {
  return mergeNotificationPreferences(base, patch);
}
function storedPatch(value: unknown): NotificationPreferencePatch {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {};
}

@Injectable()
export class NotificationPreferencesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configuration?: ConfigurationRepository,
    @Optional() private readonly mail?: PanelMailService,
    @Optional() private readonly plugins?: PluginRuntimeService,
  ) {}
  private key(userId: number) {
    return `user:${userId}:notifications:success`;
  }
  async deliveryPolicy(
    metadata: NotificationMetadata,
    preferences: ResolvedNotificationPreferences,
  ) {
    if (metadata.audience !== 'ADMIN') return null;
    const repository =
      this.configuration ?? new ConfigurationRepository(this.prisma);
    const [alerts, maintenance] = await Promise.all([
      repository.read('alerts'),
      repository.read('maintenance'),
    ]);
    const management = alerts.value.management ?? defaultAlertManagement();
    const policy = alertChannelPolicy(
      metadata,
      preferences,
      management,
      management.rules.find((rule) => rule.event === metadata.eventKey),
      new Date(),
      activeMaintenance(maintenance.value),
    );
    return alerts.value.enabled
      ? policy
      : {
          ...policy,
          channels: {
            ...policy.channels,
            toast: false,
            sound: false,
            email: false,
            discord: false,
          },
        };
  }
  async capabilities(
    userId: number,
    audience: NotificationAudience = 'PERSONAL',
  ): Promise<ResolvedNotificationPreferences['capabilities']> {
    let emailReady = false,
      discordReady = false;
    try {
      securityKey();
      const [ready, user] = await Promise.all([
        Promise.resolve().then(() =>
          (
            this.mail ??
            new PanelMailService(
              this.configuration ?? new ConfigurationRepository(this.prisma),
            )
          ).readiness(),
        ),
        Promise.resolve().then(() =>
          this.prisma.user.findUnique({
            where: { id: userId },
            select: { isActive: true, emailVerifiedAt: true },
          }),
        ),
      ]);
      emailReady =
        ready.ready &&
        ready.publicUrlReady &&
        !!user?.isActive &&
        !!user.emailVerifiedAt;
    } catch {
      /* Missing optional integrations remain unavailable. */
    }
    try {
      discordReady = this.plugins
        ? (
            await this.plugins.notificationChannelAvailability(
              [userId],
              audience,
            )
          ).has(userId)
        : false;
    } catch {
      /* No plugin detail leaves this module. */
    }
    return { emailReady, discordReady };
  }
  async get(
    userId: number,
    audience: NotificationAudience = 'PERSONAL',
  ): Promise<ResolvedNotificationPreferences> {
    const [row, legacy, capabilities] = await Promise.all([
      this.prisma.notificationPreference.findUnique({
        where: {
          userId_scopeKey: {
            userId,
            scopeKey: audience === 'ADMIN' ? 'administrative' : 'account',
          },
        },
      }),
      audience === 'ADMIN'
        ? Promise.resolve(null)
        : this.prisma.panelSetting.findUnique({
            where: { key: this.key(userId) },
          }),
      this.capabilities(userId, audience),
    ]);
    return {
      ...normalizeNotificationPreferences(
        row?.value,
        legacy?.booleanValue ?? true,
      ),
      version: row?.version ?? 0,
      capabilities,
    };
  }
  administrative(
    userId: number,
    permissions: readonly string[],
    input?: unknown,
  ) {
    if (!canReadAdministrativeNotifications(permissions))
      throw new ForbiddenException('NOTIFICATION_AUDIENCE_FORBIDDEN');
    if (input === undefined) return this.get(userId, 'ADMIN');
    return this.persist(
      userId,
      notificationPreferenceInput(input),
      undefined,
      'ADMIN',
    ).then(() => this.get(userId, 'ADMIN'));
  }
  /** One batch serves rule simulation; optional providers are checked once, never once per candidate. */
  async resolveAdministrativeMany(userIds: readonly number[]) {
    const ids = [...new Set(userIds)].slice(0, 200);
    const [rows, users, discord] = await Promise.all([
      this.prisma.notificationPreference.findMany({
        where: { userId: { in: ids }, scopeKey: 'administrative' },
      }),
      this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, isActive: true, emailVerifiedAt: true },
      }),
      this.plugins
        ?.notificationChannelAvailability(ids, 'ADMIN')
        .catch(() => new Set<number>()) ?? new Set<number>(),
    ]);
    let emailReady = false;
    try {
      securityKey();
      const ready = await (
        this.mail ??
        new PanelMailService(
          this.configuration ?? new ConfigurationRepository(this.prisma),
        )
      ).readiness();
      emailReady = ready.ready && ready.publicUrlReady;
    } catch {
      /* Unavailable mail never appears deliverable. */
    }
    const result = new Map<number, ResolvedNotificationPreferences>();
    for (const id of ids) {
      const row = rows.find((item) => item.userId === id),
        user = users.find((item) => item.id === id);
      result.set(id, {
        ...normalizeNotificationPreferences(row?.value),
        version: row?.version ?? 0,
        capabilities: {
          emailReady: emailReady && !!user?.isActive && !!user.emailVerifiedAt,
          discordReady: discord.has(id),
        },
      });
    }
    return result;
  }
  /** One account read and one scoped query serve an entire inbox. */
  async resolveMany(userId: number, serviceIds: readonly string[]) {
    const account = await this.get(userId);
    const ids = [...new Set(serviceIds)].slice(0, 200);
    const rows = ids.length
      ? await this.prisma.notificationPreference.findMany({
          where: { userId, serviceId: { in: ids } },
        })
      : [];
    const byService = new Map(rows.map((row) => [row.serviceId, row]));
    const result = new Map<string, ResolvedNotificationPreferences>([
      ['account', account],
    ]);
    for (const id of ids) {
      const row = byService.get(id);
      result.set(
        id,
        row && !row.inherit
          ? mergePreferences(account, storedPatch(row.value))
          : account,
      );
    }
    return result;
  }
  async getForService(
    userId: number,
    serviceId: string,
  ): Promise<ServiceNotificationPreferences> {
    await resolveServiceAccess(this.prisma, userId, serviceId, 'service:view');
    return this.resolveForService(userId, serviceId);
  }
  /** Delivery resolves saved scopes after the caller has independently authorized the event. */
  async resolveForService(
    userId: number,
    serviceId: string,
  ): Promise<ServiceNotificationPreferences> {
    const [account, row] = await Promise.all([
      this.get(userId),
      this.prisma.notificationPreference.findUnique({
        where: {
          userId_scopeKey: { userId, scopeKey: `service:${serviceId}` },
        },
      }),
    ]);
    const inherit = row?.inherit ?? true;
    const preferences = inherit ? null : storedPatch(row?.value);
    return {
      serviceId,
      inherit,
      preferences,
      resolved: preferences ? mergePreferences(account, preferences) : account,
      version: row?.version ?? 0,
    };
  }
  async save(
    userId: number,
    input: unknown,
  ): Promise<ResolvedNotificationPreferences> {
    await this.persist(userId, notificationPreferenceInput(input));
    return this.get(userId);
  }
  async saveForService(
    userId: number,
    serviceId: string,
    input: unknown,
  ): Promise<ServiceNotificationPreferences> {
    const patch = notificationPreferenceInput(input, true);
    await this.persist(userId, patch, serviceId);
    return this.getForService(userId, serviceId);
  }
  private async persist(
    userId: number,
    patch: NotificationPreferencePatch & { inherit?: boolean },
    serviceId?: string,
    audience: NotificationAudience = 'PERSONAL',
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
      if (serviceId)
        await resolveServiceAccess(tx, userId, serviceId, 'service:view');
      const scopeKey = serviceId
        ? `service:${serviceId}`
        : audience === 'ADMIN'
          ? 'administrative'
          : 'account';
      const current = await tx.notificationPreference.findUnique({
        where: { userId_scopeKey: { userId, scopeKey } },
      });
      if (
        patch.expectedVersion !== undefined &&
        patch.expectedVersion !== (current?.version ?? 0)
      )
        throw new ConflictException('NOTIFICATION_PREFERENCES_CHANGED');
      const before = storedPatch(current?.value);
      const inherit = serviceId ? (patch.inherit ?? false) : false;
      const value = inherit
        ? {}
        : {
            ...(patch.categoryOverrides || before.categoryOverrides
              ? {
                  categoryOverrides: {
                    ...before.categoryOverrides,
                    ...patch.categoryOverrides,
                  },
                }
              : {}),
            ...(patch.hideServiceName !== undefined ||
            before.hideServiceName !== undefined
              ? {
                  hideServiceName:
                    patch.hideServiceName ?? before.hideServiceName,
                }
              : {}),
            ...(patch.hideTechnicalDetails !== undefined ||
            before.hideTechnicalDetails !== undefined
              ? {
                  hideTechnicalDetails:
                    patch.hideTechnicalDetails ?? before.hideTechnicalDetails,
                }
              : {}),
            ...(before.showSuccess !== undefined
              ? { showSuccess: before.showSuccess }
              : {}),
            ...(patch.showSuccess !== undefined
              ? { showSuccess: patch.showSuccess }
              : {}),
            categories: { ...before.categories, ...patch.categories },
            channels: { ...before.channels, ...patch.channels },
            ...(patch.hideContent !== undefined ||
            before.hideContent !== undefined
              ? { hideContent: patch.hideContent ?? before.hideContent }
              : {}),
            ...(patch.severities || before.severities
              ? { severities: { ...before.severities, ...patch.severities } }
              : {}),
            ...(patch.sound || before.sound
              ? { sound: { ...before.sound, ...patch.sound } }
              : {}),
            ...(patch.quietHours || before.quietHours
              ? { quietHours: { ...before.quietHours, ...patch.quietHours } }
              : {}),
          };
      await tx.notificationPreference.upsert({
        where: { userId_scopeKey: { userId, scopeKey } },
        create: {
          userId,
          scopeKey,
          serviceId: serviceId ?? null,
          inherit,
          value,
          version: 1,
        },
        update: {
          inherit,
          value,
          version: { increment: 1 },
        },
      });
      // Keep old clients and installations reading the original preference key consistent.
      if (
        !serviceId &&
        audience === 'PERSONAL' &&
        patch.showSuccess !== undefined
      )
        await tx.panelSetting.upsert({
          where: { key: this.key(userId) },
          create: { key: this.key(userId), booleanValue: patch.showSuccess },
          update: { booleanValue: patch.showSuccess },
        });
    });
  }
}
