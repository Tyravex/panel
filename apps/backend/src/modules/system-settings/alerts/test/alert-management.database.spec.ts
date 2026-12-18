import { randomUUID } from 'node:crypto';
import {
  DEFAULT_CONFIGURATION,
  defaultAlertManagement,
  emptyAlertRecipients,
  createDefaultNotificationPreferences,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationDeliveryRepository } from '@/modules/notifications/delivery/notification-delivery.repository';
import { NotificationPreferencesService } from '@/modules/notifications/notification-preferences.service';
import { ConfigurationRepository } from '../../configuration/configuration.repository';
import { AlertManagementService } from '../management/alert-management.service';
import { collectAlertEscalations } from '../incidents/alert-escalation-collector';
import { recordAlertObservation } from '../system-alert-incidents';

requireIntegrationDatabase();
describe('Alert acknowledgement, escalation and delivery across real PostgreSQL transactions', () => {
  const suffix = randomUUID();
  const resourceId = `management-${suffix}`;
  const management = defaultAlertManagement();
  management.rules = [
    {
      event: 'diskLow',
      enabled: true,
      severity: 'warning',
      recipientMode: 'inherit',
      recipients: emptyAlertRecipients(),
      mandatoryRecipients: emptyAlertRecipients(),
      channels: {},
      repeatMinutes: null,
      notifyRecovery: true,
      escalation: [
        {
          id: 'step-one',
          afterMinutes: 10,
          onlyUnacknowledged: true,
          severity: 'error',
          recipients: emptyAlertRecipients(),
        },
      ],
    },
  ];
  const config = { ...DEFAULT_CONFIGURATION.alerts, enabled: true, management };
  const started = new Date(Date.now() - 3600000);
  const observation = {
    event: 'diskLow' as const,
    resourceId,
    resourceName: 'Isolated alert',
    unhealthy: true,
  };
  let prisma: PrismaService,
    userId: number,
    incidentId: string,
    notificationId: number;
  let service: AlertManagementService;
  const actor = () => ({
    id: userId,
    username: `alert-${suffix}`,
    permissions: ['system:read', 'system:manage', 'node:read'],
  });
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    userId = (
      await prisma.user.create({
        data: {
          username: `alert-${suffix}`,
          email: `${suffix}@example.invalid`,
          password: 'isolated-test-only',
        },
      })
    ).id;
    const repository = {
      read: jest.fn().mockResolvedValue({ value: config, version: 7 }),
    } as unknown as ConfigurationRepository;
    const preferences = {
      get: jest.fn().mockResolvedValue(createDefaultNotificationPreferences()),
    } as unknown as NotificationPreferencesService;
    service = new AlertManagementService(prisma, repository, preferences);
    await recordAlertObservation(prisma, observation, config, started);
    incidentId = (
      await prisma.systemAlertIncident.findUniqueOrThrow({
        where: { sourceKey: `diskLow:${resourceId}` },
      })
    ).id;
    notificationId = (
      await prisma.notification.create({
        data: {
          userId,
          content: 'Isolated alert',
          audience: 'ADMIN',
          category: 'INFRASTRUCTURE',
          severity: 'warning',
          eventKey: 'diskLow',
          resourceType: 'NODE',
          resourceId,
          incidentId,
          sourceRevision: 1,
        },
      })
    ).id;
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.adminAuditLog.deleteMany({ where: { actorId: userId } });
      await prisma.systemTask.deleteMany({
        where: {
          OR: [
            { dedupeKey: { startsWith: `system-incident:${incidentId}:` } },
            { dedupeKey: { startsWith: `system-escalation:${incidentId}:` } },
          ],
        },
      });
      await prisma.notification.deleteMany({ where: { userId } });
      await prisma.systemAlertIncident.deleteMany({ where: { resourceId } });
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.$disconnect();
    }
  });
  it('only one concurrent acknowledgement wins; acknowledgement changes neither read state nor active incident state', async () => {
    const outcomes = await Promise.allSettled([
      service.acknowledge(actor(), incidentId, {
        acknowledged: true,
        expectedVersion: 0,
        note: 'Investigating',
      }),
      service.acknowledge(actor(), incidentId, {
        acknowledged: true,
        expectedVersion: 0,
      }),
    ]);
    expect(outcomes.filter((item) => item.status === 'fulfilled')).toHaveLength(
      1,
    );
    const state = await prisma.systemAlertIncident.findUniqueOrThrow({
      where: { id: incidentId },
    });
    expect(state).toMatchObject({
      active: true,
      acknowledgedById: userId,
      acknowledgementVersion: 1,
      revision: 1,
    });
    expect(
      (
        await prisma.notification.findUniqueOrThrow({
          where: { id: notificationId },
        })
      ).read,
    ).toBe(false);
    expect(
      await prisma.adminAuditLog.count({
        where: { actorId: userId, action: 'SYSTEM_ALERT_ACKNOWLEDGED' },
      }),
    ).toBe(1);
    await expect(
      service.acknowledge(
        { ...actor(), permissions: ['system:manage'] },
        incidentId,
        { acknowledged: false, expectedVersion: 1 },
      ),
    ).rejects.toThrow('ALERT_RESOURCE_FORBIDDEN');
  });
  it('acknowledgement pauses unacknowledged escalation; release allows one durable step despite concurrent collectors and restart', async () => {
    await collectAlertEscalations(prisma, config, new Date());
    expect(
      await prisma.systemAlertEscalation.count({ where: { incidentId } }),
    ).toBe(0);
    await service.acknowledge(actor(), incidentId, {
      acknowledged: false,
      expectedVersion: 1,
    });
    await Promise.all([
      collectAlertEscalations(prisma, config),
      collectAlertEscalations(prisma, config),
    ]);
    await collectAlertEscalations(prisma, config);
    expect(
      await prisma.systemAlertEscalation.count({ where: { incidentId } }),
    ).toBe(1);
    expect(
      await prisma.systemTask.count({
        where: { dedupeKey: `system-escalation:${incidentId}:step-one` },
      }),
    ).toBe(1);
    expect(
      await prisma.systemAlertIncident.findUniqueOrThrow({
        where: { id: incidentId },
      }),
    ).toMatchObject({ active: true, revision: 2, escalatedSeverity: 'error' });
  });
  it('confirmed recovery prevents later escalation and acknowledgement', async () => {
    await recordAlertObservation(
      prisma,
      { ...observation, unhealthy: false },
      config,
      new Date(),
    );
    management.rules[0].escalation.push({
      id: 'step-two',
      afterMinutes: 20,
      onlyUnacknowledged: false,
      severity: 'critical',
      recipients: emptyAlertRecipients(),
    });
    await collectAlertEscalations(prisma, config);
    expect(
      await prisma.systemAlertEscalation.count({ where: { incidentId } }),
    ).toBe(1);
    await expect(
      service.acknowledge(actor(), incidentId, {
        acknowledged: true,
        expectedVersion: 2,
      }),
    ).rejects.toThrow('ALERT_INCIDENT_CHANGED');
  });
  it('simulation performs no writes, never grants resource access and does not expose account names without user:read', async () => {
    const before = await Promise.all([
      prisma.notification.count(),
      prisma.systemTask.count(),
      prisma.adminAuditLog.count(),
    ]);
    const result = await service.simulate(actor(), {
      event: 'diskLow',
      resourceId,
      management,
    });
    expect(result.persisted).toBe(false);
    expect(result.results.every((row) => !('username' in row))).toBe(true);
    expect(
      await Promise.all([
        prisma.notification.count(),
        prisma.systemTask.count(),
        prisma.adminAuditLog.count(),
      ]),
    ).toEqual(before);
    await expect(
      service.simulate(
        { ...actor(), permissions: ['system:manage'] },
        { event: 'diskLow', resourceId, management },
      ),
    ).rejects.toThrow('ALERT_RESOURCE_FORBIDDEN');
    await expect(
      service.simulate(actor(), {
        event: 'diskLow',
        resourceId,
        management: {
          ...management,
          defaultRecipients: {
            ...emptyAlertRecipients(),
            roleIds: ['does-not-exist'],
          },
        },
      }),
    ).rejects.toThrow();
  });
  it('email delivery claims are unique and accepted sends cannot be replayed', async () => {
    const repository = new NotificationDeliveryRepository(prisma);
    const leases = await Promise.all([
      repository.begin(notificationId, userId, 1),
      repository.begin(notificationId, userId, 1),
    ]);
    expect(leases.filter(Boolean)).toHaveLength(1);
    await repository.finish(leases.find(Boolean)!, { delivered: true });
    expect(await repository.begin(notificationId, userId, 1)).toBeNull();
    expect(
      await prisma.notificationDeliveryAttempt.count({
        where: { delivery: { notificationId } },
      }),
    ).toBe(1);
  });
  it('expired provider leases become unknown and are never automatically sent a second time', async () => {
    await prisma.notification.update({
      where: { id: notificationId },
      data: { deliveryRevision: 2 },
    });
    const repository = new NotificationDeliveryRepository(prisma),
      lease = await repository.begin(notificationId, userId, 2);
    expect(lease).not.toBeNull();
    await prisma.notificationDelivery.update({
      where: { id: lease!.id },
      data: { leaseUntil: new Date(Date.now() - 1000) },
    });
    expect(await repository.begin(notificationId, userId, 2)).toBeNull();
    expect(await repository.begin(notificationId, userId, 2)).toBeNull();
    expect(
      await prisma.notificationDelivery.findUniqueOrThrow({
        where: { id: lease!.id },
      }),
    ).toMatchObject({
      status: 'FAILED',
      attempts: 1,
      lastErrorCode: 'DELIVERY_RESULT_UNKNOWN',
    });
  });
});
