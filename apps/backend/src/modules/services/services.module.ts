import { ServiceBotIdentityService } from './identity/service-bot-identity.service';
import { ServiceBotIdentityController } from './identity/service-bot-identity.controller';
import { ServiceWorkspaceBroker } from './workspace/service-workspace.broker';
import {
  ServiceWorkspaceController,
  AdminServiceWorkspaceController,
  AgentWorkspaceController,
} from './workspace/service-workspace.controller';
import {
  ServiceProjectFilesController,
  AdminServiceProjectFilesController,
} from './files/service-project-files.controller';
import { AgentProjectFilesController } from './files/agent-project-files.controller';
import { AgentProjectFilesService } from './files/agent-project-files.service';
import { ServiceProjectFilesService } from './files/service-project-files.service';
import { ProjectFilesStore } from './files/project-files.store';
import { Module } from '@nestjs/common';
import { MinecraftVersionsService } from './minecraft/minecraft-versions.service';
import { ServiceMinecraftService } from './minecraft/service-minecraft.service';
import {
  ServiceMinecraftController,
  AdminServiceMinecraftController,
} from './minecraft/service-minecraft.controller';

import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';
import { AdminServicesService } from './admin-services.service';
import { AdminServicesController } from './admin-services.controller';
import { ServiceEnvironmentService } from './configuration/service-environment.service';
import { ServiceCompatibilityService } from './configuration/service-compatibility.service';
import { NodesModule } from '../nodes/nodes.module';
import { AgentEnvironmentController } from './configuration/agent-environment.controller';
import { AgentEnvironmentService } from './configuration/agent-environment.service';
import { ServiceGitProjectService } from './configuration/service-git-project.service';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { ServiceOwnerInstallationController } from './configuration/service-owner-installation.controller';
import { ServiceOwnerEnvironmentController } from './configuration/service-owner-environment.controller';
import { ServiceOwnerConfigurationController } from './configuration/service-owner-configuration.controller';
import { ServiceOwnerConfigurationService } from './configuration/service-owner-configuration.service';
import { ServiceDescriptionService } from './description/service-description.service';
import {
  ServiceDescriptionController,
  AdminServiceDescriptionController,
} from './description/service-description.controller';
import { ServiceDashboardController } from './dashboard/service-dashboard.controller';
import { ServiceCardMetricsService } from './dashboard/service-card-metrics.service';

@Module({
  // Minecraft configuration remains separate from bot source configuration.
  exports: [ServiceProjectFilesService, ServiceWorkspaceBroker],
  imports: [NodesModule],
  controllers: [
    ServiceDescriptionController,
    AdminServiceDescriptionController,
    ServiceDashboardController,
    ServiceMinecraftController,
    AdminServiceMinecraftController,
    ServiceBotIdentityController,
    ServiceWorkspaceController,
    AdminServiceWorkspaceController,
    AgentWorkspaceController,
    ServiceProjectFilesController,
    AdminServiceProjectFilesController,
    AgentProjectFilesController,
    ServicesController,
    AdminServicesController,
    AgentEnvironmentController,
    ServiceOwnerInstallationController,
    ServiceOwnerEnvironmentController,
    ServiceOwnerConfigurationController,
  ],
  providers: [
    ServiceDescriptionService,
    ServiceCardMetricsService,
    MinecraftVersionsService,
    ServiceMinecraftService,
    ServiceBotIdentityService,
    ServiceWorkspaceBroker,
    ProjectFilesStore,
    ServiceProjectFilesService,
    AgentProjectFilesService,
    ServicesService,
    AdminServicesService,
    ServiceEnvironmentService,
    ServiceCompatibilityService,
    AgentEnvironmentService,
    ServiceGitProjectService,
    RemoteJsonService,
    ServiceOwnerConfigurationService,
  ],
})
export class ServicesModule {}
