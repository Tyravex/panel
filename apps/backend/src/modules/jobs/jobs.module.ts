import { ServicesModule } from '../services/services.module';

import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { ServiceJobsController } from './service-jobs.controller';
import { ServiceJobsService } from './service-jobs.service';
import { AdminServiceJobsController } from './admin-service-jobs.controller';
import { NodesModule } from '../nodes/nodes.module';
import { ServiceCommandWorker } from './service-command.worker';
import { ServiceInstallCancellationService } from './service-install-cancellation.service';
import { ServiceOperationRecoveryService } from './service-operation-recovery.service';
import { ServiceOperationRecoveryController } from './service-operation-recovery.controller';

@Module({
  exports: [ServiceJobsService],
  imports: [ServicesModule, AuthModule, NotificationsModule, NodesModule],
  controllers: [
    ServiceOperationRecoveryController,
    JobsController,
    ServiceJobsController,
    AdminServiceJobsController,
  ],
  providers: [
    ServiceOperationRecoveryService,
    ServiceInstallCancellationService,
    ServiceCommandWorker,
    JobsService,
    ServiceJobsService,
  ],
})
export class JobsModule {}
