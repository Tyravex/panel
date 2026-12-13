import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { ConfigurationRepository } from './configuration/configuration.repository';
import { MaintenancePolicy } from './maintenance/maintenance.policy';
import { SystemTaskRepository } from './operations/system-task.repository';
import { PanelMailService } from './mail/panel-mail.service';
import { MailCredentialsService } from './mail/mail-credentials.service';
import { PanelUpdateHostChannel } from '../panel-updates/execution/host-channel';
import { PanelUpdateLock } from '../panel-updates/execution/update-lock';
import { PanelBackupStore } from './backups/panel-backup.store';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    PanelBackupStore,
    PanelUpdateHostChannel,
    PanelUpdateLock,
    ConfigurationRepository,
    MaintenancePolicy,
    SystemTaskRepository,
    PanelMailService,
    MailCredentialsService,
  ],
  exports: [
    PanelBackupStore,
    PanelUpdateHostChannel,
    PanelUpdateLock,
    ConfigurationRepository,
    MaintenancePolicy,
    SystemTaskRepository,
    PanelMailService,
    MailCredentialsService,
  ],
})
export class ConfigurationCoreModule {}
