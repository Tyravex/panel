import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsController } from './notifications.controller';
import { NotificationPreferencesController } from './notification-preferences.controller';
import { NotificationPreferencesService } from './notification-preferences.service';

@Module({
  providers: [NotificationsService, NotificationsGateway, NotificationPreferencesService],
  controllers: [NotificationsController, NotificationPreferencesController],
  exports: [NotificationsService, NotificationsGateway],
})
export class NotificationsModule { }
