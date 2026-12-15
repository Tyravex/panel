import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { ServiceAccessModule } from '@/modules/services/access/service-access.module';
import { ServiceWorkspaceModule } from '@/modules/services/workspace/service-workspace.module';
import { JobsModule } from '@/modules/jobs/jobs.module';
import { CredentialCoreModule } from './credentials/credential-core.module';
import { AccountCredentialsService } from './credentials/account-credentials.service';
import { AccountCredentialsController } from './credentials/account-credentials.controller';
import { AccountActivityService } from './activity/account-activity.service';
import { AccountActivityController } from './activity/account-activity.controller';
import { ClientApiGuard } from './client-api/client-api.guard';
import { ClientApiService } from './client-api/client-api.service';
import { ClientApiController } from './client-api/client-api.controller';
@Module({
  imports: [
    AuthModule,
    CredentialCoreModule,
    ServiceAccessModule,
    ServiceWorkspaceModule,
    JobsModule,
  ],
  providers: [
    AccountCredentialsService,
    AccountActivityService,
    ClientApiGuard,
    ClientApiService,
  ],
  controllers: [
    AccountCredentialsController,
    AccountActivityController,
    ClientApiController,
  ],
})
export class AccountModule {}
