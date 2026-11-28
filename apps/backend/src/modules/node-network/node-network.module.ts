import { Module } from '@nestjs/common';
import { NodePortStateController } from './ports/node-port-state.controller';
import { NodePortStateService } from './ports/node-port-state.service';
import { NodeAddressesController } from './addresses/node-addresses.controller';
import { NodeAddressesService } from './addresses/node-addresses.service';
import { NetworkAdministrationService } from './administration/network-administration.service';
import { NetworkAdministrationController } from './administration/network-administration.controller';
import { NodeNetworkService } from './node-network.service';
import { ServiceWorkspaceModule } from '@/modules/services/workspace/service-workspace.module';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { ServiceNetworkConfigurationService } from './service-network-configuration.service';
import {
  NodeNetworkController,
  ServiceNetworkController,
  AdminServiceNetworkController,
} from './node-network.controller';
@Module({
  imports: [ServiceWorkspaceModule, NodesModule],
  providers: [
    NodePortStateService,
    NodeAddressesService,
    NodeNetworkService,
    ServiceNetworkConfigurationService,
    NetworkAdministrationService,
  ],
  controllers: [
    NodePortStateController,
    NodeAddressesController,
    NetworkAdministrationController,
    NodeNetworkController,
    ServiceNetworkController,
    AdminServiceNetworkController,
  ],
})
export class NodeNetworkModule {}
