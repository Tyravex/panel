import { Module } from '@nestjs/common';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { ServiceWorkspaceBroker } from './service-workspace.broker';

@Module({
  imports: [NodesModule],
  providers: [ServiceWorkspaceBroker],
  exports: [ServiceWorkspaceBroker],
})
export class ServiceWorkspaceModule {}
