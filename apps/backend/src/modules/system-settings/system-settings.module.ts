import {
  Module,
  RequestMethod,
  type NestModule,
  type MiddlewareConsumer,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from '@/modules/auth/auth.module';
import { ConfigurationCoreModule } from './configuration-core.module';
import { ConfigurationController } from './configuration/configuration.controller';
import { MaintenanceController } from './maintenance/maintenance.controller';
import { MaintenanceGuard } from './maintenance/maintenance.guard';
import { LoginProtectionMiddleware } from '@/modules/auth/security/login-protection.middleware';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { StatusModule } from '@/modules/status/status.module';
import { SystemTaskWorker } from './operations/system-task.worker';
import { PanelBackupStore } from './backups/panel-backup.store';
import { PanelBackupsController } from './backups/panel-backups.controller';
import { PanelMailController } from './mail/panel-mail.controller';
import { SystemDiagnosticsController } from './diagnostics/system-diagnostics.controller';
import { ResourcePresetsController } from './resources/resource-presets.controller';

@Module({
  imports: [
    AuthModule,
    ConfigurationCoreModule,
    NotificationsModule,
    NodesModule,
    StatusModule,
  ],
  controllers: [
    ConfigurationController,
    MaintenanceController,
    PanelBackupsController,
    PanelMailController,
    SystemDiagnosticsController,
    ResourcePresetsController,
  ],
  providers: [
    PanelBackupStore,
    SystemTaskWorker,
    { provide: APP_GUARD, useClass: MaintenanceGuard },
  ],
})
export class SystemSettingsModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoginProtectionMiddleware)
      .forRoutes(
        { path: 'auth/login', method: RequestMethod.POST },
        { path: 'auth/mfa/verify', method: RequestMethod.POST },
        { path: 'auth/password-reset', method: RequestMethod.POST },
        { path: 'auth/password-reset/complete', method: RequestMethod.POST },
        { path: 'auth/email-verification', method: RequestMethod.POST },
      );
  }
}
