import { randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { NotificationSummaryService } from '../summary/notification-summary.service';
import { NotificationsService } from '../notifications.service';

requireIntegrationDatabase();
describe('Contextual notification aggregates on isolated PostgreSQL', () => {
  let prisma: PrismaService,
    summary: NotificationSummaryService,
    notifications: NotificationsService;
  let owner: number, recipient: number, categoryId: string, serviceId: string;
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    summary = new NotificationSummaryService(prisma);
    notifications = new NotificationsService(prisma);
    const key = randomUUID();
    owner = (
      await prisma.user.create({
        data: {
          username: 'context_owner_' + key,
          email: key + '@example.invalid',
          password: 'isolated-test-only',
        },
      })
    ).id;
    recipient = (
      await prisma.user.create({
        data: {
          username: 'context_reader_' + key,
          email: 'reader_' + key + '@example.invalid',
          password: 'isolated-test-only',
        },
      })
    ).id;
    categoryId = (
      await prisma.serviceCategory.create({
        data: { key: 'context_' + key, name: 'Isolated context' },
      })
    ).id;
    serviceId = (
      await prisma.service.create({
        data: { name: 'Isolated context service', categoryId, userId: owner },
      })
    ).id;
  });
  afterEach(async () => {
    await prisma.notification.deleteMany({
      where: { userId: { in: [owner, recipient] } },
    });
    await prisma.serviceMember.deleteMany({ where: { serviceId } });
  });
  afterAll(async () => {
    await prisma.service.delete({ where: { id: serviceId } });
    await prisma.serviceCategory.delete({ where: { id: categoryId } });
    await prisma.user.deleteMany({ where: { id: { in: [owner, recipient] } } });
    await prisma.$disconnect();
  });
  it('counts all 255 unread rows, not a 200-item inbox page, grouped cards or occurrence totals', async () => {
    await prisma.notification.createMany({
      data: Array.from({ length: 255 }, () => ({
        userId: recipient,
        content: 'Repeated administrative failure',
        audience: 'ADMIN',
        category: 'INFRASTRUCTURE',
        severity: 'error',
        eventKey: 'nodeOffline',
        resourceType: 'NODE',
        occurrences: 7,
      })),
    });
    const counts = await summary.get(recipient, ['node:read']);
    expect(counts).toEqual({
      personal: { unread: 0 },
      administrative: {
        unread: 255,
        errorUnread: 255,
        criticalUnread: 0,
        importantUnread: 255,
      },
    });
    expect(
      await notifications.findForUser(recipient, ['node:read'], 'admin'),
    ).toHaveLength(200);
  });
  it('isolates recipient, category grants, severity and read state without consulting mute preferences', async () => {
    await prisma.notification.createMany({
      data: [
        ...['error', 'critical', 'warning', 'info', 'success'].map(
          (severity) => ({
            userId: recipient,
            content: 'Node event',
            audience: 'ADMIN',
            category: 'INFRASTRUCTURE',
            severity,
            eventKey: 'nodeOffline',
          }),
        ),
        {
          userId: recipient,
          content: 'Read error',
          audience: 'ADMIN',
          severity: 'error',
          eventKey: 'nodeOffline',
          read: true,
        },
        {
          userId: recipient,
          content: 'Private mail failure',
          audience: 'ADMIN',
          severity: 'critical',
          eventKey: 'smtpFailed',
        },
        {
          userId: recipient,
          content: 'Personal failure',
          audience: 'PERSONAL',
          severity: 'error',
        },
        {
          userId: owner,
          content: 'Another recipient',
          audience: 'ADMIN',
          severity: 'critical',
          eventKey: 'nodeOffline',
        },
      ],
    });
    expect(await summary.get(recipient, ['node:read'])).toEqual({
      personal: { unread: 1 },
      administrative: {
        unread: 5,
        criticalUnread: 1,
        errorUnread: 1,
        importantUnread: 2,
      },
    });
    expect((await summary.get(recipient)).administrative).toBeNull();
    expect(
      (await summary.get(recipient, ['system:read'])).administrative
        ?.importantUnread,
    ).toBe(0);
  });
  it('requires current service:view membership, and removes counts immediately after revocation', async () => {
    await notifications.create(recipient, 'Service failure', {
      audience: 'PERSONAL',
      category: 'SERVICE',
      severity: 'error',
      resourceType: 'SERVICE',
      resourceId: serviceId,
    });
    expect((await summary.get(recipient)).personal.unread).toBe(0);
    await prisma.serviceMember.create({
      data: { serviceId, userId: recipient, permissions: ['service:view'] },
    });
    expect((await summary.get(recipient)).personal.unread).toBe(1);
    await prisma.serviceMember.update({
      where: { serviceId_userId: { serviceId, userId: recipient } },
      data: { permissions: [] },
    });
    expect((await summary.get(recipient)).personal.unread).toBe(0);
  });
  it('keeps read state independent of incident resolution and supports explicit unread acknowledgements', async () => {
    const row = await notifications.create(recipient, 'Node unavailable', {
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      severity: 'critical',
      eventKey: 'nodeOffline',
    });
    await notifications.markBatch(
      recipient,
      { items: [{ id: row.id, occurrences: 1 }] },
      ['node:read'],
    );
    expect(
      (await summary.get(recipient, ['node:read'])).administrative
        ?.importantUnread,
    ).toBe(0);
    expect(
      (await prisma.notification.findUniqueOrThrow({ where: { id: row.id } }))
        .resolvedAt,
    ).toBeNull();
    await notifications.markBatch(
      recipient,
      { items: [{ id: row.id, occurrences: 1 }] },
      ['node:read'],
      false,
    );
    expect(
      (await summary.get(recipient, ['node:read'])).administrative
        ?.criticalUnread,
    ).toBe(1);
    await prisma.notification.delete({ where: { id: row.id } });
    expect(
      (await summary.get(recipient, ['node:read'])).administrative
        ?.importantUnread,
    ).toBe(0);
  });
  it('stores the critical preference additively and rejects unsupported severities', async () => {
    await prisma.notificationPreference.create({
      data: {
        userId: recipient,
        scopeKey: 'account',
        value: { severities: { critical: false } },
      },
    });
    await expect(
      prisma.notification.create({
        data: { userId: recipient, content: 'Unsupported', severity: 'fatal' },
      }),
    ).rejects.toThrow();
    await prisma.notificationPreference.deleteMany({
      where: { userId: recipient },
    });
  });
  it('protects legacy single/all acknowledgements with the same current resource policy as the aggregate', async () => {
    const row = await notifications.create(recipient, 'Private service event', {
      audience: 'PERSONAL',
      category: 'SERVICE',
      severity: 'error',
      resourceType: 'SERVICE',
      resourceId: serviceId,
    });
    expect(await notifications.markAsRead(row.id, recipient, [])).toBe(false);
    expect(await notifications.markAllAsRead(recipient, [])).toEqual({
      count: 0,
    });
    await prisma.serviceMember.create({
      data: { serviceId, userId: recipient, permissions: ['service:view'] },
    });
    expect(await notifications.markAsRead(row.id, recipient, [])).toBe(true);
    await notifications.markBatch(
      recipient,
      { items: [{ id: row.id, occurrences: 1 }] },
      [],
      false,
    );
    await prisma.serviceMember.deleteMany({
      where: { serviceId, userId: recipient },
    });
    expect(await notifications.markAllAsRead(recipient, [])).toEqual({
      count: 0,
    });
    expect(
      (await prisma.notification.findUniqueOrThrow({ where: { id: row.id } }))
        .read,
    ).toBe(false);
    const admin = await notifications.create(recipient, 'Private node event', {
      audience: 'ADMIN',
      severity: 'critical',
      category: 'INFRASTRUCTURE',
      eventKey: 'nodeOffline',
    });
    expect(await notifications.markAsRead(admin.id, recipient, [])).toBe(false);
    expect(
      await notifications.markAsRead(admin.id, recipient, ['node:read']),
    ).toBe(true);
  });
});
