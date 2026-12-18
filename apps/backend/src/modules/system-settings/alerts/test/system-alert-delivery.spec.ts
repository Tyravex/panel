import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsService } from '@/modules/notifications/notifications.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import type { ConfigurationRepository } from '../../configuration/configuration.repository';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import {
  administrativeAlertPayload,
  deliverAdministrativeAlert,
} from '../system-alert-delivery';

describe('Administrative alert recipients, metadata and delivery channels', () => {
  const config = { ...DEFAULT_CONFIGURATION.alerts, enabled: true };
  const account = (id: number, permissions: string[], verified = true) => ({
    id,
    isActive: true,
    email: `test-${id}@tyravex.invalid`,
    language: 'pl',
    emailVerifiedAt: verified ? new Date() : null,
    roles: [{ role: { permissions: permissions.map((name) => ({ name })) } }],
  });
  const users = jest.fn<Promise<ReturnType<typeof account>[]>, [unknown]>();
  const read = jest.fn();
  const create = jest.fn<
    ReturnType<NotificationsService['create']>,
    Parameters<NotificationsService['create']>
  >();
  const sendToUser = jest.fn<
    ReturnType<NotificationsGateway['sendToUser']>,
    Parameters<NotificationsGateway['sendToUser']>
  >();
  const related = jest.fn().mockResolvedValue({ id: 20 });
  const incident = jest.fn();
  const dependencies = {
    prisma: {
      user: { findMany: users },
      notification: { findFirst: related },
      systemAlertIncident: { findUnique: incident },
    } as unknown as PrismaService,
    configuration: { read } as unknown as ConfigurationRepository,
    notifications: { create } as unknown as NotificationsService,
    gateway: { sendToUser } as unknown as NotificationsGateway,
  };
  beforeEach(() => {
    jest.clearAllMocks();
    read.mockResolvedValue({ value: config });
    incident.mockResolvedValue({
      revision: 3,
      active: false,
      event: 'certificateExpiring',
      resourceId: 'node-1',
    });
    users.mockResolvedValue([account(7, ['system:read', 'node:read'])]);
    create.mockResolvedValue({
      id: 1,
      userId: 7,
      content: 'Notification',
      createdAt: new Date(),
      read: false,
    });
  });
  const deliver = (
    event = 'nodeOffline',
    extra: Record<string, unknown> = {},
  ) =>
    deliverAdministrativeAlert(dependencies, {
      event,
      resourceId: 'node-1',
      resourceName: 'Node One',
      ...extra,
    });
  it.each([
    ['nodeOffline', 'node:read'],
    ['certificateExpiring', 'node:read'],
    ['diskLow', 'system:read'],
    ['backupFailed', 'backup:read'],
    ['backupStorageLow', 'backup:read'],
    ['smtpFailed', 'mail:read'],
    ['jobFailed', 'service:read:any'],
  ])(
    'requires target audience AND %s relevant permission %s',
    async (event, required) => {
      users.mockResolvedValue([
        account(1, ['system:read']),
        account(2, [required]),
        account(3, ['system:read', required]),
        { ...account(4, ['system:read', required]), isActive: false },
      ]);
      const result = await deliver(event);
      expect(result.recipients).toBe(required === 'system:read' ? 3 : 1);
      expect(create.mock.calls.map(([id]) => id)).toEqual(
        required === 'system:read' ? [1, 2, 3] : [3],
      );
      expect(users).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: true,
            AND: [
              {
                roles: {
                  some: {
                    role: {
                      permissions: { some: { name: { in: ['system:read'] } } },
                    },
                  },
                },
              },
              {
                roles: {
                  some: { role: { permissions: { some: { name: required } } } },
                },
              },
            ],
          },
        }),
      );
    },
  );
  it('uses the configured audience without granting unrelated resource access', async () => {
    read.mockResolvedValue({
      value: { ...config, recipientPermissions: ['node:read'] },
    });
    users.mockResolvedValue([
      account(1, ['node:read']),
      account(2, ['system:read']),
      account(3, ['node:read', 'backup:read']),
    ]);
    expect((await deliver('backupFailed')).recipients).toBe(1);
    expect(create.mock.calls[0][0]).toBe(3);
  });
  it('persists warning metadata with a shared incident source and links confirmed recovery', async () => {
    await deliver('certificateExpiring', {
      incidentId: 'incident-1',
      revision: 3,
      transition: 'RECOVERED',
      occurrenceCount: 20,
    });
    expect(create).toHaveBeenCalledWith(
      7,
      expect.stringContaining('"severity":"success"'),
      expect.objectContaining({
        audience: 'ADMIN',
        category: 'INFRASTRUCTURE',
        eventKey: 'certificateExpiring',
        resourceType: 'NODE',
        relatedNotificationId: 20,
        dedupeKey: 'system:incident-1:recovery',
        dedupeBehavior: 'incident',
        sourceRevision: 3,
      }),
    );
    expect(sendToUser).toHaveBeenCalledTimes(1);
  });
  it('never copies unexpected secrets from queued payloads into notifications', () => {
    const payload = administrativeAlertPayload({
      event: 'diskLow',
      resourceId: 'panel',
      resourceName: 'Panel',
      token: 'private',
      password: 'secret',
      severity: 'success',
    });
    expect(payload.severity).toBe('warning');
    expect(JSON.stringify(payload)).not.toMatch(
      /private|secret|password|token/,
    );
  });
  it('suppresses superseded observations and rules disabled after enqueue', async () => {
    incident.mockResolvedValueOnce({
      revision: 4,
      active: false,
      event: 'nodeOffline',
      resourceId: 'node-1',
    });
    expect(
      (await deliver('nodeOffline', { incidentId: 'incident-1', revision: 3 }))
        .recipients,
    ).toBe(0);
    read.mockResolvedValueOnce({ value: { ...config, jobFailures: false } });
    expect((await deliver('jobFailed')).recipients).toBe(0);
    expect(create).not.toHaveBeenCalled();
  });
  it('suppresses disabled monitoring and disabled recovery without deleting history', async () => {
    read.mockResolvedValueOnce({ value: { ...config, enabled: false } });
    expect((await deliver()).recipients).toBe(0);
    read.mockResolvedValueOnce({ value: { ...config, notifyRecovery: false } });
    expect(
      (await deliver('nodeOffline', { transition: 'RECOVERED' })).recipients,
    ).toBe(0);
    expect(create).not.toHaveBeenCalled();
  });
});
