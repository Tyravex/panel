import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  normalizeNotificationMetadata,
  normalizeNotificationPreferences,
  mergeNotificationPreferences,
  notificationEventEnabled,
  notificationChannelEnabled,
  type NotificationPreferencePatch,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { filterEnabledNativePermissions } from '@/rbac/plugin-roles/native-plugin-permissions';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { SystemTaskRepository } from '@/modules/system-settings/operations/system-task.repository';
import {
  PanelMailService,
  publicPanelUrl,
} from '@/modules/system-settings/mail/panel-mail.service';
import { NotificationPreferencesService } from '../notification-preferences.service';
import { notificationReadable } from '../notification-access';
import type { NotificationEmailDeliveryPort } from './notification-email.port';
import { securityKey } from '@/infrastructure/security/secret-vault';
import { NotificationDeliveryRepository } from './notification-delivery.repository';
import { NotificationRecipientAccessService } from '../access/notification-recipient-access.service';

const messages = {
  en: {
    subject: 'Tyravex notification',
    intro: 'A new event is available in your Tyravex notification history.',
    category: 'Category',
    severity: 'Status',
    history: 'Open your notification history',
    categories: {
      ACCOUNT: 'Account',
      SERVICE: 'Services',
      INFRASTRUCTURE: 'Infrastructure',
      BACKUP: 'Backups',
      UPDATE: 'Updates',
      SECURITY: 'Security',
      PLUGIN: 'Plugins',
      GENERAL: 'General',
    },
    severities: {
      success: 'Success',
      warning: 'Warning',
      error: 'Error',
      critical: 'Critical',
      info: 'Information',
    },
  },
  pl: {
    subject: 'Powiadomienie Tyravex',
    intro:
      'Nowe zdarzenie jest dostępne w Twojej historii powiadomień Tyravex.',
    category: 'Kategoria',
    severity: 'Stan',
    history: 'Otwórz historię powiadomień',
    categories: {
      ACCOUNT: 'Konto',
      SERVICE: 'Usługi',
      INFRASTRUCTURE: 'Infrastruktura',
      BACKUP: 'Kopie zapasowe',
      UPDATE: 'Aktualizacje',
      SECURITY: 'Bezpieczeństwo',
      PLUGIN: 'Pluginy',
      GENERAL: 'Ogólne',
    },
    severities: {
      success: 'Sukces',
      warning: 'Ostrzeżenie',
      error: 'Błąd',
      critical: 'Krytyczne',
      info: 'Informacja',
    },
  },
  de: {
    subject: 'Tyravex-Benachrichtigung',
    intro:
      'Ein neues Ereignis ist in deinem Tyravex-Benachrichtigungsverlauf verfügbar.',
    category: 'Kategorie',
    severity: 'Status',
    history: 'Benachrichtigungsverlauf öffnen',
    categories: {
      ACCOUNT: 'Konto',
      SERVICE: 'Dienste',
      INFRASTRUCTURE: 'Infrastruktur',
      BACKUP: 'Sicherungen',
      UPDATE: 'Aktualisierungen',
      SECURITY: 'Sicherheit',
      PLUGIN: 'Plugins',
      GENERAL: 'Allgemein',
    },
    severities: {
      success: 'Erfolg',
      warning: 'Warnung',
      error: 'Fehler',
      critical: 'Kritisch',
      info: 'Information',
    },
  },
} as const;

function identity(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

@Injectable()
export class NotificationEmailService implements NotificationEmailDeliveryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly preferences: NotificationPreferencesService,
    private readonly tasks: SystemTaskRepository,
    private readonly mail: PanelMailService,
    @Optional() private readonly delivery?: NotificationDeliveryRepository,
    @Optional()
    private readonly recipientAccess?: NotificationRecipientAccessService,
  ) {}
  recoverExpired() {
    return this.delivery?.recoverExpired() ?? Promise.resolve(0);
  }

  /** Persist an encrypted outbox item atomically with the event; SMTP never runs in the request. */
  async enqueue(
    notification: { id: number; userId: number; occurrences?: number },
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const row = await tx.notification.findUnique({
      where: { id: notification.id },
    });
    if (!row || row.userId !== notification.userId)
      throw new BadRequestException('INVALID_NOTIFICATION_EMAIL_TASK');
    const metadata = normalizeNotificationMetadata(row);
    if (row.isTest && row.testChannel !== 'email') return;
    // SMTP failure alerts must use another channel, otherwise delivery failures recursively create mail.
    if (metadata.eventKey === 'smtpFailed') return;
    const scope =
      metadata.audience !== 'ADMIN' &&
      metadata.resourceType === 'SERVICE' &&
      metadata.resourceId
        ? `service:${metadata.resourceId}`
        : null;
    // Stay on the event's transaction connection: nested pool reads can deadlock concurrent producers.
    const accountScope =
      metadata.audience === 'ADMIN' ? 'administrative' : 'account';
    const [rows, legacy] = await Promise.all([
      tx.notificationPreference.findMany({
        where: {
          userId: row.userId,
          scopeKey: { in: [accountScope, ...(scope ? [scope] : [])] },
        },
      }),
      metadata.audience === 'ADMIN'
        ? Promise.resolve(null)
        : tx.panelSetting.findUnique({
            where: { key: `user:${row.userId}:notifications:success` },
          }),
    ]);
    const account = normalizeNotificationPreferences(
      rows.find((value) => value.scopeKey === accountScope)?.value,
      legacy?.booleanValue ?? true,
    );
    const scoped = rows.find((value) => value.scopeKey === scope);
    const override =
      scoped && !scoped.inherit
        ? (scoped.value as NotificationPreferencePatch)
        : {};
    const prefs = mergeNotificationPreferences(account, override);
    if (
      !row.isTest &&
      (!notificationChannelEnabled(prefs, metadata, 'email') ||
        !notificationEventEnabled(prefs, metadata))
    )
      return;
    try {
      securityKey();
    } catch {
      return;
    }
    await this.tasks.enqueueNotificationEmail(tx, {
      userId: row.userId,
      notificationId: row.id,
      occurrences: row.occurrences,
      deliveryRevision: row.deliveryRevision,
    });
    await this.delivery?.enqueue(tx, row);
  }

  async deliver(
    payload: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<{ delivered: boolean; skipped?: string }> {
    if (
      !this.delivery ||
      !identity(payload.occurrences) ||
      Object.keys(payload).some(
        (key) =>
          ![
            'userId',
            'notificationId',
            'occurrences',
            'deliveryRevision',
          ].includes(key),
      ) ||
      !identity(payload.userId) ||
      !identity(payload.notificationId) ||
      (payload.deliveryRevision !== undefined &&
        !identity(payload.deliveryRevision))
    )
      return this.performDelivery(payload, signal);
    const lease = await this.delivery.begin(
      payload.notificationId,
      payload.userId,
      payload.deliveryRevision,
    );
    if (!lease) return { delivered: false, skipped: 'alreadyHandled' };
    try {
      const result = await this.performDelivery(payload, signal);
      await this.delivery.finish(lease, result);
      return result;
    } catch (error) {
      // A broken SMTP connection after DATA may still have delivered the message.
      // Only a failure proven to occur before dispatch permits a later retry.
      await this.delivery.finish(
        lease,
        { delivered: false },
        true,
        error instanceof Error &&
          error.message === 'SMTP_CONFIGURATION_REQUIRED'
          ? 'SMTP_DELIVERY_FAILED'
          : 'DELIVERY_RESULT_UNKNOWN',
      );
      throw error;
    }
  }
  private async performDelivery(
    payload: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<{ delivered: boolean; skipped?: string }> {
    if (
      !identity(payload.userId) ||
      !identity(payload.notificationId) ||
      !identity(payload.occurrences) ||
      (payload.deliveryRevision !== undefined &&
        !identity(payload.deliveryRevision)) ||
      Object.keys(payload).some(
        (key) =>
          ![
            'userId',
            'notificationId',
            'occurrences',
            'deliveryRevision',
          ].includes(key),
      )
    )
      throw new BadRequestException('INVALID_NOTIFICATION_EMAIL_TASK');
    const row = await this.prisma.notification.findUnique({
      where: { id: payload.notificationId },
    });
    if (
      !row ||
      row.userId !== payload.userId ||
      (row.supersededById !== null && row.supersededById !== undefined)
    )
      return { delivered: false, skipped: 'unavailable' };
    if (
      row.occurrences !== payload.occurrences ||
      (payload.deliveryRevision !== undefined &&
        row.deliveryRevision !== payload.deliveryRevision) ||
      (row.incidentId && row.resolvedAt && row.severity !== 'success')
    )
      return { delivered: false, skipped: 'superseded' };
    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        isActive: true,
        email: true,
        emailVerifiedAt: true,
        language: true,
        roles: {
          select: {
            role: { select: { permissions: { select: { name: true } } } },
          },
        },
      },
    });
    if (!user?.isActive || !user.emailVerifiedAt)
      return { delivered: false, skipped: 'recipientUnavailable' };
    const permissions = await filterEnabledNativePermissions(
      this.prisma,
      user.roles.flatMap((membership) =>
        membership.role.permissions.map((permission) => permission.name),
      ),
    );
    if (!notificationReadable(row, permissions))
      return { delivered: false, skipped: 'accessRevoked' };
    if (
      this.recipientAccess &&
      !(await this.recipientAccess.canRead(user.id, row, permissions))
    )
      return { delivered: false, skipped: 'accessRevoked' };
    if (row.isTest && row.testChannel !== 'email')
      return { delivered: false, skipped: 'muted' };
    const metadata = normalizeNotificationMetadata(row);
    if (
      metadata.resourceType === 'SERVICE' &&
      metadata.resourceId &&
      !(
        metadata.audience === 'ADMIN' &&
        permissions.includes('service:read:any')
      )
    ) {
      try {
        await resolveServiceAccess(
          this.prisma,
          user.id,
          metadata.resourceId,
          'service:view',
        );
      } catch {
        return { delivered: false, skipped: 'accessRevoked' };
      }
    }
    const prefs =
      metadata.audience === 'ADMIN'
        ? await this.preferences.get(user.id, 'ADMIN')
        : metadata.resourceType === 'SERVICE' && metadata.resourceId
          ? (
              await this.preferences.resolveForService(
                user.id,
                metadata.resourceId,
              )
            ).resolved
          : await this.preferences.get(user.id);
    if (
      (!row.isTest || row.testChannel !== 'email') &&
      (!notificationChannelEnabled(prefs, metadata, 'email') ||
        !notificationEventEnabled(prefs, metadata))
    )
      return { delivered: false, skipped: 'muted' };
    const policy = row.isTest
      ? null
      : await this.preferences.deliveryPolicy?.(metadata, prefs);
    if (policy && !policy.channels.email)
      return {
        delivered: false,
        skipped: policy.silenced ? 'silenced' : 'muted',
      };
    const ready = await this.mail.readiness();
    if (!ready.ready || !ready.publicUrlReady)
      return { delivered: false, skipped: 'mailUnavailable' };
    const url = `${publicPanelUrl()}${metadata.audience === 'ADMIN' ? '/admin/notifications' : '/notifications'}`;
    const text =
      messages[
        user.language === 'pl' ? 'pl' : user.language === 'de' ? 'de' : 'en'
      ];
    // Never interpolate raw notification JSON, resource names, tokens or provider responses into mail.
    const body = `${text.intro}\n\n${text.category}: ${text.categories[metadata.category]}\n${text.severity}: ${text.severities[metadata.severity]}\n\n${text.history}: ${url}`;
    if (signal?.aborted) throw new Error('SYSTEM_TASK_INTERRUPTED');
    // Recheck occurrence immediately before dispatch: queued repetitions must not send outdated alerts.
    const current = await this.prisma.notification.findUnique({
      where: { id: row.id },
      select: {
        userId: true,
        occurrences: true,
        deliveryRevision: true,
        resolvedAt: true,
        supersededById: true,
      },
    });
    if (
      !current ||
      current.userId !== user.id ||
      current.occurrences !== payload.occurrences ||
      (payload.deliveryRevision !== undefined &&
        current.deliveryRevision !== payload.deliveryRevision) ||
      (current.supersededById !== null &&
        current.supersededById !== undefined) ||
      (row.incidentId && current.resolvedAt && row.severity !== 'success')
    )
      return { delivered: false, skipped: 'superseded' };
    if (signal?.aborted) throw new Error('SYSTEM_TASK_INTERRUPTED');
    await this.mail.sendText(user.email, text.subject, body);
    return { delivered: true };
  }
}
