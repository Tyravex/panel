import { Module } from '@nestjs/common';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { ServiceAccessModule } from '../access/service-access.module';
import { ServiceOperationsService } from './service-operations.service';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import {
  ServiceOperationsController,
  AdminServiceOperationsController,
  AgentServiceOperationsController,
} from './service-operations.controller';
@Module({
  imports: [NodesModule, ServiceAccessModule, NotificationsModule],
  providers: [ServiceOperationsService],
  exports: [ServiceOperationsService],
  controllers: [
    ServiceOperationsController,
    AdminServiceOperationsController,
    AgentServiceOperationsController,
  ],
})
export class ServiceOperationsModule {}
