import { Module } from '@nestjs/common';
import { CredentialCoreModule } from '@/modules/account/credentials/credential-core.module';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { ServiceAccessModule } from '../access/service-access.module';
import { ServiceSftpService } from './service-sftp.service';
import {
  ServiceSftpController,
  AdminServiceSftpController,
  AgentServiceSftpController,
} from './service-sftp.controller';
@Module({
  imports: [NodesModule, ServiceAccessModule, CredentialCoreModule],
  providers: [ServiceSftpService],
  exports: [ServiceSftpService],
  controllers: [
    ServiceSftpController,
    AdminServiceSftpController,
    AgentServiceSftpController,
  ],
})
export class ServiceSftpModule {}
