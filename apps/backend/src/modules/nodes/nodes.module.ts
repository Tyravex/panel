import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  NodeUpdatesController,
  NodeUpdateWorkerController,
} from './updates/node-updates.controller';
import { NodeUpdatesService } from './updates/node-updates.service';
import { NodeUpdateWorkerService } from './updates/node-update-worker.service';
import { NodeUpdateInventoryService } from './updates/node-update-inventory.service';
import { NodeUpdateInventoryController } from './updates/node-update-inventory.controller';
import { NodeServicesController } from './administration/node-services.controller';
import { NodeServicesService } from './administration/node-services.service';

import { PrismaService } from '../../prisma/prisma.service';
import { NodesController, NodesHeartbeatController } from './nodes.controller';
import { NodesService } from './nodes.service';
import { NodeTokenService } from './node-token.service';
import { NodeHeartbeatMonitorService } from './services/node-heartbeat-monitor.service';
import { AgentCommandsService } from './transport/commands/agent-commands.service';
import { AgentCommandRecoveryService } from './transport/commands/agent-command-recovery.service';
import { AgentWebSocketLifecycle } from './transport/websocket/agent-websocket.lifecycle';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [
    NodeUpdateInventoryController,
    NodeUpdatesController,
    NodeUpdateWorkerController,
    NodeServicesController,
    NodesController,
    NodesHeartbeatController,
  ],
  providers: [
    NodeUpdateInventoryService,
    NodeUpdatesService,
    NodeUpdateWorkerService,
    NodeServicesService,
    NodesService,
    NodeTokenService,
    NodeHeartbeatMonitorService,
    {
      provide: AgentCommandsService,
      useFactory: (prisma: PrismaService) => new AgentCommandsService(prisma),
      inject: [PrismaService],
    },
    {
      provide: AgentCommandRecoveryService,
      useFactory: (
        prisma: PrismaService,
        commandsService: AgentCommandsService,
      ) => new AgentCommandRecoveryService(prisma, commandsService),
      inject: [PrismaService, AgentCommandsService],
    },
    AgentWebSocketLifecycle,
  ],
  exports: [
    AgentCommandsService,
    AgentWebSocketLifecycle,
    NodesService,
    NodeTokenService,
  ],
})
export class NodesModule {}
