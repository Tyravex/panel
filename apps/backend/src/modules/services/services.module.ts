import { PluginRuntimeModule } from '@/modules/plugins/sdk/plugin-runtime.module';
import { ServiceGamesModule } from './games/service-games.module';
import { ServiceBotIdentityService } from './identity/service-bot-identity.service';
import { ServiceAccessModule } from './access/service-access.module';
import { ServiceDatabasesModule } from './databases/service-databases.module';
import { ServiceOperationsModule } from './operations/service-operations.module';
import { ServiceSftpModule } from './sftp/service-sftp.module';
import { ServiceOrganizationModule } from './organization/service-organization.module';
import { ServiceTransfersModule } from './transfers/service-transfers.module';
import { ServiceInvitationsController } from './members/service-invitations.controller';
import { ServiceMembersService } from './members/service-members.service';
import { MinecraftExtensionsController } from './minecraft/extensions/minecraft-extensions.controller';
import { MinecraftExtensionsService } from './minecraft/extensions/minecraft-extensions.service';
import { ModrinthProvider } from './minecraft/extensions/modrinth.provider';
import { SoftwareVersionsService } from './software/software-versions.service';
import {
  ServiceSoftwareVersionsController,
  AdminSoftwareVersionsController,
} from './software/software-versions.controller';
import { SoftwareViewService } from './software/software-view.service';
import { MinecraftToolsService } from './minecraft/tools/minecraft-tools.service';
import {
  MinecraftToolsController,
  AdminMinecraftToolsController,
} from './minecraft/tools/minecraft-tools.controller';
import { SoftwarePlanService } from './software/software-plan.service';
import { SoftwareOperationsService } from './software/software-operations.service';
import { MinecraftSoftwareProvider } from './software/providers/minecraft-software.provider';
import {
  ServiceSoftwareController,
  AdminServiceSoftwareController,
} from './software/software.controller';
import { ServiceBotIdentityController } from './identity/service-bot-identity.controller';
import { ServiceWorkspaceModule } from './workspace/service-workspace.module';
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
import { MinecraftProxyService } from './minecraft/proxy/minecraft-proxy.service';
import { MinecraftProxyProvider } from './minecraft/proxy/minecraft-proxy.provider';
import {
  MinecraftProxyController,
  AdminMinecraftProxyController,
} from './minecraft/proxy/minecraft-proxy.controller';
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
import { ServicePresentationService } from './presentation/service-presentation.service';
import {
  ServicePresentationController,
  AdminServicePresentationController,
} from './presentation/service-presentation.controller';

@Module({
  // Minecraft configuration remains separate from bot source configuration.
  exports: [ServiceProjectFilesService, ServiceWorkspaceModule],
  imports: [
    ServiceGamesModule,
    PluginRuntimeModule,
    NodesModule,
    ServiceWorkspaceModule,
    ServiceAccessModule,
    ServiceDatabasesModule,
    ServiceOperationsModule,
    ServiceSftpModule,
    ServiceOrganizationModule,
    ServiceTransfersModule,
  ],
  controllers: [
    MinecraftProxyController,
    AdminMinecraftProxyController,
    ServiceInvitationsController,
    MinecraftExtensionsController,
    ServicePresentationController,
    AdminServicePresentationController,
    MinecraftToolsController,
    AdminMinecraftToolsController,
    ServiceSoftwareController,
    AdminServiceSoftwareController,
    ServiceDescriptionController,
    AdminServiceDescriptionController,
    ServiceDashboardController,
    ServiceMinecraftController,
    AdminServiceMinecraftController,
    ServiceBotIdentityController,
    ServiceSoftwareVersionsController,
    AdminSoftwareVersionsController,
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
    MinecraftProxyService,
    MinecraftProxyProvider,
    ServiceMembersService,
    MinecraftExtensionsService,
    ModrinthProvider,
    ServicePresentationService,
    MinecraftToolsService,
    SoftwareViewService,
    SoftwarePlanService,
    SoftwareOperationsService,
    MinecraftSoftwareProvider,
    ServiceDescriptionService,
    ServiceCardMetricsService,
    MinecraftVersionsService,
    ServiceMinecraftService,
    ServiceBotIdentityService,
    SoftwareVersionsService,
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
