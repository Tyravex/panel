import { Module } from '@nestjs/common';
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
  controllers: [
    NodeServicesController,
    NodesController,
    NodesHeartbeatController,
  ],
  providers: [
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
