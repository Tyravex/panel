import {
  ALERT_RECIPIENT_PERMISSIONS,
  inferNotificationMetadata,
  systemAlertRequiredPermission,
  canReadNotificationMetadata,
  defaultAlertManagement,
  alertRecipientDecision,
  type AlertRecipientSelector,
} from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsService } from '@/modules/notifications/notifications.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import type { ConfigurationRepository } from '../configuration/configuration.repository';
import { ConflictException } from '@nestjs/common';

const events = [
  'nodeOffline',
  'diskLow',
  'certificateExpiring',
  'backupStorageLow',
  'jobFailed',
  'backupFailed',
  'smtpFailed',
];
const infrastructure = [
  'nodeOffline',
  'diskLow',
  'certificateExpiring',
  'backupStorageLow',
];
const identifier = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(value)
    ? value
    : undefined;

/** Copy only supported public metadata; an unexpected queued payload must never expose credentials. */
export function administrativeAlertPayload(raw: Record<string, unknown>) {
  if (
    typeof raw.event !== 'string' ||
    !events.includes(raw.event) ||
    !identifier(raw.resourceId)
  )
    throw new Error('INVALID_SYSTEM_ALERT');
  const event = raw.event;
  const transition =
    infrastructure.includes(event) && raw.transition === 'RECOVERED'
      ? 'RECOVERED'
      : infrastructure.includes(event) &&
          raw.transition === 'ESCALATED' &&
          identifier(raw.escalationStepId)
        ? 'ESCALATED'
        : raw.transition === 'REPEAT'
          ? 'REPEAT'
          : 'OPEN';
  return {
    event,
    resourceId: identifier(raw.resourceId)!,
    resourceName:
      typeof raw.resourceName === 'string'
        ? raw.resourceName.replace(/\p{Cc}/gu, ' ').slice(0, 200)
        : identifier(raw.resourceId)!,
    sourceKey: `${event}:${identifier(raw.eventId) ?? identifier(raw.resourceId)!}`,
    ...(identifier(raw.eventId) ? { eventId: identifier(raw.eventId)! } : {}),
    transition,
    ...(identifier(raw.escalationStepId)
      ? { escalationStepId: identifier(raw.escalationStepId)! }
      : {}),
    ...(identifier(raw.incidentId)
      ? { incidentId: identifier(raw.incidentId)! }
      : {}),
    ...(Number.isSafeInteger(raw.revision) && Number(raw.revision) > 0
      ? { revision: Number(raw.revision) }
      : {}),
    ...(Number.isSafeInteger(raw.occurrenceCount) &&
    Number(raw.occurrenceCount) > 0
      ? { occurrenceCount: Number(raw.occurrenceCount) }
      : {}),
    severity:
      transition === 'RECOVERED'
        ? 'success'
        : ['diskLow', 'certificateExpiring', 'backupStorageLow'].includes(event)
          ? 'warning'
          : 'error',
  };
}

export async function deliverAdministrativeAlert(
  dependencies: {
    prisma: PrismaService;
    configuration: ConfigurationRepository;
    notifications: NotificationsService;
    gateway: NotificationsGateway;
  },
  raw: Record<string, unknown>,
) {
  const { prisma, configuration, notifications, gateway } = dependencies;
  const config = (await configuration.read('alerts')).value;
  if (!config.enabled) return { recipients: 0 };
  const payload = administrativeAlertPayload(raw);
  const management = config.management ?? defaultAlertManagement();
  const rule = management.rules.find((item) => item.event === payload.event);
  if (rule && !rule.enabled) return { recipients: 0 };
  if (payload.transition !== 'RECOVERED' && rule)
    payload.severity = rule.severity;
  if (
    (payload.event === 'jobFailed' && !config.jobFailures) ||
    (payload.event === 'backupFailed' && !config.backupFailures) ||
    (payload.event === 'smtpFailed' && !config.smtpFailures)
  )
    return { recipients: 0 };
  if (
    payload.transition === 'RECOVERED' &&
    (!(config.notifyRecovery ?? true) || (rule && !rule.notifyRecovery))
  )
    return { recipients: 0 };
  const escalationRecipients: AlertRecipientSelector[] = [];
  if (payload.incidentId && payload.revision) {
    const incident = await prisma.systemAlertIncident.findUnique({
      where: { id: payload.incidentId },
      select: {
        revision: true,
        active: true,
        event: true,
        resourceId: true,
        escalatedSeverity: true,
        acknowledgedAt: true,
      },
    });
    // Queued/retried tasks may outlive their observation; never announce a superseded incident state.
    if (
      !incident ||
      incident.revision !== payload.revision ||
      incident.event !== payload.event ||
      incident.resourceId !== payload.resourceId ||
      incident.active === (payload.transition === 'RECOVERED')
    )
      return { recipients: 0 };
    if (payload.transition !== 'RECOVERED' && incident.escalatedSeverity) {
      payload.severity = incident.escalatedSeverity;
      const receipts = await prisma.systemAlertEscalation.findMany({
        where: { incidentId: payload.incidentId },
        select: { stepId: true },
      });
      for (const step of rule?.escalation ?? [])
        if (
          receipts.some((receipt) => receipt.stepId === step.id) &&
          !(step.onlyUnacknowledged && incident.acknowledgedAt)
        )
          escalationRecipients.push(step.recipients);
    }
  }
  const audience = (config.recipientPermissions ?? ['system:read']).filter(
    (permission) =>
      (ALERT_RECIPIENT_PERMISSIONS as readonly string[]).includes(permission),
  );
  if (!audience.length && !config.management) return { recipients: 0 };
  const required = systemAlertRequiredPermission(payload.event);
  const content = 'tyravex:system:v1:' + JSON.stringify(payload);
  const metadata = inferNotificationMetadata(content);
  let cursor: number | undefined;
  let recipients = 0;
  for (;;) {
    const accounts = await prisma.user.findMany({
      where: {
        isActive: true,
        AND: [
          ...(!config.management
            ? [
                {
                  roles: {
                    some: {
                      role: {
                        permissions: { some: { name: { in: audience } } },
                      },
                    },
                  },
                },
              ]
            : []),
          {
            roles: {
              some: { role: { permissions: { some: { name: required } } } },
            },
          },
        ],
      },
      select: {
        id: true,
        isActive: true,
        roles: {
          select: {
            role: {
              select: { id: true, permissions: { select: { name: true } } },
            },
          },
        },
      },
      take: 100,
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const account of accounts) {
      const permissions = account.roles.flatMap((binding) =>
        binding.role.permissions.map((permission) => permission.name),
      );
      if (
        !account.isActive ||
        ![
          rule,
          ...escalationRecipients.map((recipients) => ({
            ...rule!,
            enabled: true,
            recipientMode: 'replace' as const,
            recipients,
          })),
        ].some(
          (recipientRule) =>
            alertRecipientDecision(
              {
                id: account.id,
                active: account.isActive,
                roleIds: account.roles.map((binding) => binding.role.id),
                permissions,
              },
              payload.event,
              audience,
              management,
              recipientRule,
            ).selected,
        ) ||
        !canReadNotificationMetadata(metadata, permissions)
      )
        continue;
      const related =
        payload.transition === 'RECOVERED' && payload.incidentId
          ? await prisma.notification.findFirst({
              where: {
                userId: account.id,
                audience: 'ADMIN',
                dedupeKey: { startsWith: `system:${payload.incidentId}:` },
                severity: { not: 'success' },
              },
              orderBy: { id: 'desc' },
              select: { id: true },
            })
          : null;
      const notification = await notifications
        .create(account.id, content, {
          ...metadata,
          ...(payload.incidentId && payload.revision
            ? {
                dedupeKey: `system:${payload.incidentId}:${payload.transition === 'RECOVERED' ? 'recovery' : 'active'}`,
                dedupeBehavior: 'incident',
                incidentId: payload.incidentId,
                sourceRevision: payload.revision,
              }
            : {}),
          ...(!payload.incidentId && payload.eventId
            ? {
                dedupeKey: `system-event:${payload.sourceKey}`,
                dedupeBehavior: 'event' as const,
                sourceRevision: 1,
              }
            : {}),
          ...(related ? { relatedNotificationId: related.id } : {}),
        })
        .catch((error: unknown) => {
          // A recovery/new observation can supersede this task while recipients are paginated.
          if (
            error instanceof ConflictException &&
            error.message === 'NOTIFICATION_INCIDENT_SUPERSEDED'
          )
            return null;
          throw error;
        });
      if (!notification) continue;
      await gateway.sendToUser(account.id, notification);
      recipients += 1;
    }
    if (accounts.length < 100) break;
    cursor = accounts.at(-1)!.id;
  }
  return { recipients };
}
