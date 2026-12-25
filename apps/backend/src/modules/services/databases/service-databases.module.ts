import { Module } from '@nestjs/common';
import { DatabaseHostsService } from './database-hosts.service';
import { DatabaseProvidersService } from './providers/database-providers.service';
import { ServiceDatabasesService } from './service-databases.service';
import { DatabaseWorkspaceService } from './operations/database-workspace.service';
import { DatabaseWorkspaceController } from './operations/database-workspace.controller';
import { DatabaseOperationWorker } from './operations/database-operation.worker';
import { DatabaseArchiveStore } from './backups/database-archive.store';
import { DatabaseNativeTools } from './backups/database-native-tools';
import { DatabaseUploadGuard } from './operations/database-upload.guard';
import {
  ServiceDatabasesController,
  AdminServiceDatabasesController,
  AdminDatabaseHostsController,
} from './service-databases.controller';
@Module({
  controllers: [
    DatabaseWorkspaceController,
    ServiceDatabasesController,
    AdminServiceDatabasesController,
    AdminDatabaseHostsController,
  ],
  providers: [
    DatabaseWorkspaceService,
    DatabaseOperationWorker,
    DatabaseArchiveStore,
    DatabaseNativeTools,
    DatabaseUploadGuard,
    DatabaseHostsService,
    DatabaseProvidersService,
    ServiceDatabasesService,
  ],
  exports: [ServiceDatabasesService],
})
export class ServiceDatabasesModule {}
