import { PrismaService } from '@/prisma/prisma.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { SystemTaskRepository } from '../../operations/system-task.repository';
import { deliverSystemAlertTest } from '../system-alert-test';
import { SystemAlertsController } from '../system-alerts.controller';

describe('Private administrative alert test', () => {
  const account = { findUnique: jest.fn(), findMany: jest.fn() };
  const notifications = { create: jest.fn() },
    gateway = { sendToUser: jest.fn() };
  const tasks = { enqueue: jest.fn() },
    sensitive = { verifyPassword: jest.fn() };
  beforeEach(() => {
    jest.resetAllMocks();
    account.findUnique.mockResolvedValue({
      isActive: true,
      roles: [
        {
          role: {
            permissions: [{ name: 'system:manage' }, { name: 'system:read' }],
          },
        },
      ],
    });
    notifications.create.mockResolvedValue({ id: 42, userId: 7 });
    tasks.enqueue.mockResolvedValue({ id: 'test-alert', status: 'PENDING' });
  });
  const deliver = (id: number | null) =>
    deliverSystemAlertTest(
      { user: account } as unknown as PrismaService,
      notifications as unknown as NotificationsService,
      gateway as unknown as NotificationsGateway,
      id,
    );
  it('notifies only the initiating administrator without querying the admin population', async () => {
    await expect(deliver(7)).resolves.toEqual({ delivered: true });
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(
      7,
      'tyravex:system:v1:{"event":"SYSTEM_ALERT_TEST","test":true,"severity":"info"}',
      {
        audience: 'ADMIN',
        eventKey: 'SYSTEM_ALERT_TEST',
        category: 'GENERAL',
        severity: 'info',
        isTest: true,
        testChannel: 'panel',
      },
    );
    expect(gateway.sendToUser).toHaveBeenCalledWith(7, { id: 42, userId: 7 });
    expect(account.findMany).not.toHaveBeenCalled();
  });
  it.each([null, -1, 0, NaN])(
    'rejects invalid recipient %s without fan-out',
    async (id) => {
      await expect(deliver(id)).rejects.toThrow('INVALID_SYSTEM_ALERT_TEST');
      expect(notifications.create).not.toHaveBeenCalled();
    },
  );
  it('does not deliver to deleted or inactive accounts', async () => {
    account.findUnique.mockResolvedValue(null);
    await expect(deliver(7)).rejects.toThrow(
      'SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE',
    );
    account.findUnique.mockResolvedValue({ isActive: false });
    await expect(deliver(7)).rejects.toThrow(
      'SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE',
    );
    expect(notifications.create).not.toHaveBeenCalled();
  });
  it('rechecks administration permissions after enqueue instead of trusting an old task', async () => {
    account.findUnique.mockResolvedValue({
      isActive: true,
      roles: [{ role: { permissions: [{ name: 'system:read' }] } }],
    });
    await expect(deliver(7)).rejects.toThrow(
      'SYSTEM_ALERT_TEST_RECIPIENT_UNAVAILABLE',
    );
    expect(notifications.create).not.toHaveBeenCalled();
  });
  it('checks the password before enqueueing and uses the existing per-account minute dedupe key', async () => {
    const controller = new SystemAlertsController(
      tasks as unknown as SystemTaskRepository,
      sensitive as unknown as SensitiveActionsService,
    );
    await controller.test(
      { user: { id: 7, username: 'admin' } },
      { confirmationPassword: 'a-safe-fixture' },
    );
    expect(sensitive.verifyPassword).toHaveBeenCalledWith(7, 'a-safe-fixture');
    expect(tasks.enqueue).toHaveBeenCalledWith(
      'SYSTEM_ALERT',
      { event: 'SYSTEM_ALERT_TEST', test: true },
      {
        actor: { id: 7, username: 'admin' },
        dedupeKey: `system-alert-test:7:${Math.floor(Date.now() / 60000)}`,
      },
    );
    expect(sensitive.verifyPassword.mock.invocationCallOrder[0]).toBeLessThan(
      tasks.enqueue.mock.invocationCallOrder[0],
    );
    expect(JSON.stringify(tasks.enqueue.mock.calls)).not.toContain(
      'a-safe-fixture',
    );
    sensitive.verifyPassword.mockRejectedValue(
      new Error('PASSWORD_CONFIRMATION_RATE_LIMITED'),
    );
    tasks.enqueue.mockClear();
    await expect(
      controller.test(
        { user: { id: 7, username: 'admin' } },
        { confirmationPassword: 'a-safe-fixture' },
      ),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_RATE_LIMITED');
    expect(tasks.enqueue).not.toHaveBeenCalled();
  });
});
