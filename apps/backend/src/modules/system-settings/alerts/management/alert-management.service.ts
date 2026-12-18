import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canReadNotificationMetadata,
  defaultAlertManagement,
  inferNotificationMetadata,
  alertRecipientDecision,
  alertChannelPolicy,
  validateAlertManagement,
  SYSTEM_ALERT_EVENTS,
  activeMaintenance,
  createDefaultNotificationPreferences,
  systemAlertRequiredPermission,
  type AlertManagementConfiguration,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationPreferencesService } from '@/modules/notifications/notification-preferences.service';
import { filterEnabledNativePermissions } from '@/rbac/plugin-roles/native-plugin-permissions';
import { ConfigurationRepository } from '../../configuration/configuration.repository';
import { invalidateNotifications } from '@/modules/notifications/realtime/notification-events';
import { validateAlertReferences } from '../policy/alert-reference-validation';

export type AlertActor = {
  id: number;
  username: string;
  permissions: string[];
};
const metadata = (event: string, resourceId: string) =>
  inferNotificationMetadata(
    'tyravex:system:v1:' + JSON.stringify({ event, resourceId }),
  );
@Injectable()
export class AlertManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuration: ConfigurationRepository,
    private readonly preferences: NotificationPreferencesService,
  ) {}
  async state(actor: AlertActor) {
    const config = await this.configuration.read('alerts');
    const allowed = SYSTEM_ALERT_EVENTS.filter((event) =>
      actor.permissions.includes(systemAlertRequiredPermission(event)),
    );
    const [active, incidents, deliveryErrors] = await Promise.all([
      this.prisma.systemAlertIncident.count({
        where: { active: true, event: { in: allowed } },
      }),
      this.prisma.systemAlertIncident.findMany({
        where: { event: { in: allowed } },
        orderBy: { lastObservedAt: 'desc' },
        take: 50,
        select: {
          id: true,
          event: true,
          resourceId: true,
          resourceName: true,
          active: true,
          openedAt: true,
          lastObservedAt: true,
          occurrenceCount: true,
          recoveredAt: true,
          acknowledgedById: true,
          acknowledgedAt: true,
          acknowledgementNote: true,
          acknowledgementVersion: true,
          escalatedSeverity: true,
        },
      }),
      actor.permissions.includes('mail:read')
        ? this.prisma.systemTask.count({
            where: {
              kind: 'NOTIFICATION_EMAIL',
              status: 'FAILED',
              finishedAt: { gte: new Date(Date.now() - 86400000) },
            },
          })
        : 0,
    ]);
    return {
      configurationVersion: config.version,
      activeIncidents: active,
      incidents,
      deliveryErrorsLastDay: deliveryErrors,
      historyLimit: 50,
      events: allowed,
    };
  }
  async directory(actor: AlertActor) {
    const canReadUsers = actor.permissions.includes('user:read'),
      canReadRoles = actor.permissions.includes('role:read');
    const [roles, users, permissions] = await Promise.all([
      canReadRoles
        ? this.prisma.role.findMany({
            orderBy: { name: 'asc' },
            take: 100,
            select: {
              id: true,
              name: true,
              permissions: { select: { name: true } },
              _count: { select: { users: true } },
            },
          })
        : [],
      canReadUsers
        ? this.prisma.user.findMany({
            where: { isActive: true },
            orderBy: { id: 'asc' },
            take: 200,
            select: {
              id: true,
              username: true,
              roles: { select: { roleId: true } },
            },
          })
        : [],
      canReadRoles
        ? this.prisma.permission.findMany({
            orderBy: { name: 'asc' },
            take: 500,
            select: { name: true },
          })
        : [],
    ]);
    return {
      roles,
      users,
      permissions: permissions.map((row) => row.name),
      canReadUsers,
      canReadRoles,
      userLimit: 200,
      roleLimit: 100,
    };
  }
  async simulate(actor: AlertActor, raw: unknown) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new BadRequestException('INVALID_ALERT_SIMULATION');
    const input = raw as Record<string, unknown>;
    if (
      Object.keys(input).some(
        (key) => !['event', 'resourceId', 'management'].includes(key),
      ) ||
      !SYSTEM_ALERT_EVENTS.includes(input.event as never) ||
      typeof input.resourceId !== 'string' ||
      !/^[A-Za-z0-9._:-]{1,100}$/.test(input.resourceId)
    )
      throw new BadRequestException('INVALID_ALERT_SIMULATION');
    const event = String(input.event),
      context = metadata(event, input.resourceId);
    if (!canReadNotificationMetadata(context, actor.permissions))
      throw new ForbiddenException('ALERT_RESOURCE_FORBIDDEN');
    const config = (await this.configuration.read('alerts')).value;
    const management = (input.management ??
      config.management ??
      defaultAlertManagement()) as AlertManagementConfiguration;
    try {
      validateAlertManagement(management);
    } catch {
      throw new BadRequestException('INVALID_ALERT_MANAGEMENT');
    }
    await validateAlertReferences(this.prisma, management);
    const rule = management.rules.find((item) => item.event === event);
    if (rule) context.severity = rule.severity;
    const candidates = await this.prisma.user.findMany({
      where: { isActive: true },
      take: 201,
      orderBy: { id: 'asc' },
      select: {
        id: true,
        username: true,
        roles: {
          select: {
            roleId: true,
            role: { select: { permissions: { select: { name: true } } } },
          },
        },
      },
    });
    const enabledPermissions = new Set(
      await filterEnabledNativePermissions(this.prisma, [
        ...new Set(
          candidates.flatMap((user) =>
            user.roles.flatMap((binding) =>
              binding.role.permissions.map((item) => item.name),
            ),
          ),
        ),
      ]),
    );
    const selectedCandidates = candidates.slice(0, 200).map((user) => {
      const permissions = user.roles
        .flatMap((binding) => binding.role.permissions.map((item) => item.name))
        .filter((permission) => enabledPermissions.has(permission));
      return {
        user,
        decision: alertRecipientDecision(
          {
            id: user.id,
            active: true,
            roleIds: user.roles.map((binding) => binding.roleId),
            permissions,
          },
          event,
          config.recipientPermissions ?? ['system:read'],
          management,
          rule,
        ),
      };
    });
    const selectedIds = selectedCandidates
      .filter((item) => item.decision.selected)
      .map((item) => item.user.id);
    const preferenceMap = this.preferences.resolveAdministrativeMany
      ? await this.preferences.resolveAdministrativeMany(selectedIds)
      : new Map(
          await Promise.all(
            selectedIds.map(
              async (id) =>
                [id, await this.preferences.get(id, 'ADMIN')] as const,
            ),
          ),
        );
    const maintenance = activeMaintenance(
      (await this.configuration.read('maintenance')).value,
    );
    const sourceEnabled =
      event === 'jobFailed'
        ? config.jobFailures
        : event === 'backupFailed'
          ? config.backupFailures
          : event === 'smtpFailed'
            ? config.smtpFailures
            : true;
    const matched = config.enabled && sourceEnabled && (!rule || rule.enabled);
    const results = [];
    for (const { user, decision } of selectedCandidates) {
      const prefs =
        preferenceMap.get(user.id) ?? createDefaultNotificationPreferences();
      const delivery = alertChannelPolicy(
        context,
        prefs,
        management,
        rule,
        new Date(),
        maintenance,
      );
      if (!matched)
        for (const channel of ['toast', 'sound', 'email', 'discord'] as const)
          delivery.channels[channel] = false;
      results.push({
        userId: user.id,
        ...(actor.permissions.includes('user:read')
          ? { username: user.username }
          : {}),
        ...decision,
        ...(decision.selected ? { delivery } : {}),
      });
    }
    return {
      event,
      enabled: config.enabled,
      matched,
      results,
      selected: results.filter((row) => row.selected).length,
      limited: candidates.length > 200,
      limit: 200,
      persisted: false,
    };
  }
  async acknowledge(actor: AlertActor, id: string, raw: unknown) {
    if (
      !/^[A-Za-z0-9._:-]{1,100}$/.test(id) ||
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw)
    )
      throw new BadRequestException('INVALID_ALERT_ACKNOWLEDGEMENT');
    const input = raw as Record<string, unknown>;
    if (
      Object.keys(input).some(
        (key) => !['acknowledged', 'expectedVersion', 'note'].includes(key),
      ) ||
      typeof input.acknowledged !== 'boolean' ||
      !Number.isSafeInteger(input.expectedVersion) ||
      Number(input.expectedVersion) < 0 ||
      (input.note !== undefined &&
        (typeof input.note !== 'string' ||
          input.note.length > 500 ||
          /\p{Cc}/u.test(input.note)))
    )
      throw new BadRequestException('INVALID_ALERT_ACKNOWLEDGEMENT');
    const result = await this.prisma.$transaction(async (tx) => {
      const first = await tx.systemAlertIncident.findUnique({
        where: { id },
        select: { sourceKey: true },
      });
      if (!first) throw new NotFoundException('ALERT_INCIDENT_NOT_FOUND');
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847221, hashtext(${first.sourceKey}))::text`;
      const incident = await tx.systemAlertIncident.findUniqueOrThrow({
        where: { id },
      });
      if (
        !canReadNotificationMetadata(
          metadata(incident.event, incident.resourceId),
          actor.permissions,
        )
      )
        throw new ForbiddenException('ALERT_RESOURCE_FORBIDDEN');
      if (
        !incident.active ||
        incident.acknowledgementVersion !== input.expectedVersion
      )
        throw new ConflictException('ALERT_INCIDENT_CHANGED');
      const updated = await tx.systemAlertIncident.update({
        where: { id },
        data: {
          acknowledgedById: input.acknowledged ? actor.id : null,
          acknowledgedAt: input.acknowledged ? new Date() : null,
          acknowledgementNote: input.acknowledged
            ? (typeof input.note === 'string' ? input.note.trim() : null) ||
              null
            : null,
          acknowledgementVersion: { increment: 1 },
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId: actor.id,
          action: input.acknowledged
            ? 'SYSTEM_ALERT_ACKNOWLEDGED'
            : 'SYSTEM_ALERT_ACKNOWLEDGEMENT_RELEASED',
          targetType: 'SYSTEM_ALERT',
          targetId: id,
          metadata: { event: incident.event, resourceId: incident.resourceId },
        },
      });
      return updated;
    });
    invalidateNotifications({});
    return {
      id: result.id,
      acknowledgedAt: result.acknowledgedAt,
      acknowledgedById: result.acknowledgedById,
      acknowledgementVersion: result.acknowledgementVersion,
    };
  }
}
