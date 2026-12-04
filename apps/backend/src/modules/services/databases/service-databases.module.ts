import { Module } from '@nestjs/common';
import { DatabaseHostsService } from './database-hosts.service';
import { DatabaseProvidersService } from './providers/database-providers.service';
import { ServiceDatabasesService } from './service-databases.service';
import {
  ServiceDatabasesController,
  AdminServiceDatabasesController,
  AdminDatabaseHostsController,
} from './service-databases.controller';
@Module({
  controllers: [
    ServiceDatabasesController,
    AdminServiceDatabasesController,
    AdminDatabaseHostsController,
  ],
  providers: [
    DatabaseHostsService,
    DatabaseProvidersService,
    ServiceDatabasesService,
  ],
  exports: [ServiceDatabasesService],
})
export class ServiceDatabasesModule {}
