import { Module } from '@nestjs/common';
import { NodeNetworkService } from './node-network.service';
import {
  NodeNetworkController,
  ServiceNetworkController,
  AdminServiceNetworkController,
} from './node-network.controller';
@Module({
  providers: [NodeNetworkService],
  controllers: [
    NodeNetworkController,
    ServiceNetworkController,
    AdminServiceNetworkController,
  ],
})
export class NodeNetworkModule {}
