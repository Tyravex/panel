import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { ConfigurationRepository } from './configuration/configuration.repository';
import { MaintenancePolicy } from './maintenance/maintenance.policy';
import { SystemTaskRepository } from './operations/system-task.repository';
import { PanelMailService } from './mail/panel-mail.service';
import { MailCredentialsService } from './mail/mail-credentials.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [
    ConfigurationRepository,
    MaintenancePolicy,
    SystemTaskRepository,
    PanelMailService,
    MailCredentialsService,
  ],
  exports: [
    ConfigurationRepository,
    MaintenancePolicy,
    SystemTaskRepository,
    PanelMailService,
    MailCredentialsService,
  ],
})
export class ConfigurationCoreModule {}
