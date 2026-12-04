import { Module } from '@nestjs/common';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { ServiceAccessModule } from '../access/service-access.module';
import { ServiceWorkspaceBroker } from './service-workspace.broker';

@Module({
  imports: [NodesModule, ServiceAccessModule],
  providers: [ServiceWorkspaceBroker],
  exports: [ServiceWorkspaceBroker],
})
export class ServiceWorkspaceModule {}
