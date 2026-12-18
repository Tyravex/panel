import { Test } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationCoreModule } from '@/modules/system-settings/configuration-core.module';
import { NotificationsModule } from '../../notifications.module';
import { NotificationsService } from '../../notifications.service';
import { NOTIFICATION_EMAIL_DELIVERY } from '../notification-email.port';
import { NotificationEmailService } from '../notification-email.service';

describe('Notification e-mail dependency graph', () => {
  it('resolves the exported outbox port without module cycles or starting background workers', async () => {
    const row = {
      id: 31,
      userId: 7,
      occurrences: 1,
      content: 'Notification',
      createdAt: new Date(),
      read: false,
    };
    const tx = {
      notification: {
        create: jest.fn().mockResolvedValue(row),
        findUnique: jest.fn().mockResolvedValue(row),
      },
      notificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
      panelSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const prisma = {
      $transaction: jest
        .fn()
        .mockImplementation((callback: (value: typeof tx) => unknown) =>
          callback(tx),
        ),
    };
    const module = await Test.createTestingModule({
      imports: [ConfigurationCoreModule, NotificationsModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    try {
      expect(module.get(NOTIFICATION_EMAIL_DELIVERY)).toBe(
        module.get(NotificationEmailService),
      );
      expect(
        await module.get(NotificationsService).create(7, 'Notification'),
      ).toEqual(row);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.notificationPreference.findMany).toHaveBeenCalledTimes(1);
    } finally {
      await module.close();
    }
  });
});
