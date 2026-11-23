import { Module } from '@nestjs/common';
import { JobsModule } from '@/modules/jobs/jobs.module';
import { ServicesModule } from '@/modules/services/services.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import {
  ServiceSchedulesController,
  AdminServiceSchedulesController,
} from './service-schedules.controller';
import { ServiceSchedulesService } from './service-schedules.service';
import { ServiceSchedulesWorker } from './service-schedules.worker';

@Module({
  imports: [JobsModule, ServicesModule, NotificationsModule],
  controllers: [ServiceSchedulesController, AdminServiceSchedulesController],
  providers: [ServiceSchedulesService, ServiceSchedulesWorker],
})
export class ServiceSchedulesModule {}
