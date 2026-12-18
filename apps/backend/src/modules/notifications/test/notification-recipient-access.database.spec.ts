import { randomUUID } from 'node:crypto';
import {
  DEFAULT_CONFIGURATION,
  defaultAlertManagement,
  emptyAlertRecipients,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { NotificationRecipientAccessService } from '../access/notification-recipient-access.service';
import { NotificationSummaryService } from '../summary/notification-summary.service';
import { NotificationsService } from '../notifications.service';
requireIntegrationDatabase();
describe('Current recipient targeting is shared by history, counts and pending delivery', () => {
  const suffix = randomUUID(),
    management = defaultAlertManagement(),
    permissions = ['node:read', 'system:read'];
  let prisma: PrismaService,
    userId: number,
    roleId: string,
    id: number,
    access: NotificationRecipientAccessService,
    notifications: NotificationsService,
    summary: NotificationSummaryService;
  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    userId = (
      await prisma.user.create({
        data: {
          username: `recipient-${suffix}`,
          email: `${suffix}@example.invalid`,
          password: 'isolated-test-only',
        },
      })
    ).id;
    roleId = (
      await prisma.role.create({ data: { name: `recipient-${suffix}` } })
    ).id;
    await prisma.userRole.create({ data: { userId, roleId } });
    management.defaultRecipients = {
      ...emptyAlertRecipients(),
      roleIds: [roleId],
    };
    const configuration = {
      read: () =>
        Promise.resolve({
          value: { ...DEFAULT_CONFIGURATION.alerts, management },
          version: 1,
        }),
    } as unknown as ConfigurationRepository;
    access = new NotificationRecipientAccessService(prisma, configuration);
    notifications = new NotificationsService(
      prisma,
      undefined,
      undefined,
      access,
    );
    summary = new NotificationSummaryService(prisma, access);
    id = (
      await prisma.notification.create({
        data: {
          userId,
          content: 'Isolated alert',
          audience: 'ADMIN',
          category: 'INFRASTRUCTURE',
          severity: 'error',
          eventKey: 'nodeOffline',
          resourceType: 'NODE',
          resourceId: `node-${suffix}`,
        },
      })
    ).id;
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.notification.deleteMany({ where: { userId } });
      await prisma.userRole.deleteMany({ where: { userId } });
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.role.deleteMany({ where: { id: roleId } });
      await prisma.$disconnect();
    }
  });
  it('removes a revoked role target from current inbox, history, badge, read mutations and pending dispatch without deleting evidence', async () => {
    expect(
      (await summary.get(userId, permissions)).administrative?.importantUnread,
    ).toBe(1);
    expect(
      await access.canRead(
        userId,
        {
          id,
          audience: 'ADMIN',
          eventKey: 'nodeOffline',
          category: 'INFRASTRUCTURE',
          severity: 'error',
        },
        permissions,
      ),
    ).toBe(true);
    await prisma.userRole.delete({
      where: { userId_roleId: { userId, roleId } },
    });
    expect(
      (await summary.get(userId, permissions)).administrative?.importantUnread,
    ).toBe(0);
    expect(
      (await notifications.history(userId, { audience: 'admin' }, permissions))
        .items,
    ).toHaveLength(0);
    expect(
      await notifications.findForUser(userId, permissions, 'admin'),
    ).toHaveLength(0);
    expect(await notifications.markAsRead(id, userId, permissions)).toBe(false);
    expect(
      await access.canRead(
        userId,
        {
          id,
          audience: 'ADMIN',
          eventKey: 'nodeOffline',
          category: 'INFRASTRUCTURE',
          severity: 'error',
        },
        permissions,
      ),
    ).toBe(false);
    expect(
      await prisma.notification.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ read: false, content: 'Isolated alert' });
  });
  it('new role assignment exposes only existing records, never creates historical replay tasks', async () => {
    const before = await prisma.systemTask.count();
    await prisma.userRole.create({ data: { userId, roleId } });
    expect(
      (await notifications.history(userId, { audience: 'admin' }, permissions))
        .items,
    ).toHaveLength(1);
    expect(await prisma.systemTask.count()).toBe(before);
  });
  it('critical diagnostic tests remain in history but never count as important alerts', async () => {
    await prisma.notification.update({ where: { id }, data: { read: true } });
    await notifications.create(userId, 'Critical diagnostic', {
      audience: 'ADMIN',
      eventKey: 'SYSTEM_ALERT_TEST',
      severity: 'critical',
      category: 'GENERAL',
      isTest: true,
      testChannel: 'panel',
    });
    const count = await summary.get(userId, permissions);
    expect(count.administrative?.unread).toBe(1);
    expect(count.administrative?.importantUnread).toBe(0);
    expect(
      (
        await notifications.history(
          userId,
          { audience: 'admin', status: 'important', unread: 'true' },
          permissions,
        )
      ).items,
    ).toHaveLength(0);
  });
});
