import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsController } from './notifications.controller';
import {
  NotificationPreferencesController,
  ServiceNotificationPreferencesController,
} from './notification-preferences.controller';
import { NotificationPreferencesService } from './notification-preferences.service';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { NotificationEmailService } from './delivery/notification-email.service';
import { NOTIFICATION_EMAIL_DELIVERY } from './delivery/notification-email.port';
import { NotificationSummaryService } from './summary/notification-summary.service';
import { NotificationDeliveryRepository } from './delivery/notification-delivery.repository';
import { PluginRuntimeModule } from '@/modules/plugins/sdk/plugin-runtime.module';
import { NotificationRecipientAccessService } from './access/notification-recipient-access.service';

@Module({
  imports: [PluginRuntimeModule],
  providers: [
    NotificationRecipientAccessService,
    NotificationsService,
    NotificationDeliveryRepository,
    NotificationSummaryService,
    NotificationsGateway,
    NotificationPreferencesService,
    CookieMutationOriginGuard,
    NotificationEmailService,
    {
      provide: NOTIFICATION_EMAIL_DELIVERY,
      useExisting: NotificationEmailService,
    },
  ],
  controllers: [
    NotificationsController,
    NotificationPreferencesController,
    ServiceNotificationPreferencesController,
  ],
  exports: [
    NotificationsService,
    NotificationsGateway,
    NotificationPreferencesService,
    NotificationEmailService,
    NOTIFICATION_EMAIL_DELIVERY,
  ],
})
export class NotificationsModule {}
