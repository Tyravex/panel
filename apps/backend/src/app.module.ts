import { DomainsModule } from '@/modules/domains/domains.module';
import { AccountModule } from '@/modules/account/account.module';
import { PanelUpdatesModule } from '@/modules/panel-updates/panel-updates.module';
import { NodeNetworkModule } from '@/modules/node-network/node-network.module';
import { ServiceSchedulesModule } from '@/modules/service-schedules/service-schedules.module';
import { ThemesModule } from '@/modules/themes/themes.module';
import { ArtworkModule } from '@/modules/artwork/artwork.module';
import { BrandingModule } from '@/modules/branding/branding.module';
import { SystemSettingsModule } from '@/modules/system-settings/system-settings.module';
import { ConfigurationCoreModule } from '@/modules/system-settings/configuration-core.module';
import { AdminOverviewModule } from '@/modules/admin-overview/admin-overview.module';
import { Module } from '@nestjs/common';
import { SetupStatusModule } from '@/modules/setup/setup-status.module';
import { SetupOnboardingModule } from '@/modules/setup/onboarding/setup-onboarding.module';
import { SetupSecurityModule } from '@/modules/setup/security/setup-security.module';
import { backendPluginModules } from '@/plugins/generated-modules';
import { ConfigModule } from '@nestjs/config';

// Core
import { PrismaModule } from '@/prisma/prisma.module';
import { ObservabilityModule } from '@/infrastructure/observability/observability.module';
import { RbacModule } from '@/rbac/rbac.module';

// Authentication and users
import { AuthModule } from '@/modules/auth/auth.module';
import { UsersModule } from '@/modules/users/users.module';

// Infrastructure
import { NodesModule } from '@/modules/nodes/nodes.module';
import { RegionsModule } from '@/modules/regions/regions.module';
import { LocationsModule } from '@/modules/locations/locations.module';
import { JobsModule } from '@/modules/jobs/jobs.module';
import { StatusModule } from '@/modules/status/status.module';

// Services and installation templates
import { ServicesModule } from '@/modules/services/services.module';
import { EggsModule } from '@/modules/eggs/eggs.module';

// Extensions and localization
import { PluginsModule } from '@/modules/plugins/plugins.module';
import { LanguagesModule } from '@/modules/languages/languages.module';

// Notifications and audit
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { AdminAuditModule } from '@/modules/audit/admin-audit.module';

@Module({
  imports: [
    // Global configuration
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // Core
    PrismaModule,
    SetupStatusModule,
    SetupOnboardingModule,
    SetupSecurityModule,
    ConfigurationCoreModule,
    SystemSettingsModule,
    ObservabilityModule,
    RbacModule,

    // Authentication and users
    AuthModule,
    UsersModule,
    AccountModule,

    // Infrastructure
    NodesModule,
    RegionsModule,
    LocationsModule,
    JobsModule,
    StatusModule,

    // Services and installation templates
    ServicesModule,
    DomainsModule,
    NodeNetworkModule,
    ThemesModule,
    ArtworkModule,
    BrandingModule,
    AdminOverviewModule,
    PanelUpdatesModule,
    ServiceSchedulesModule,
    EggsModule,

    // Extensions and localization
    PluginsModule,
    ...backendPluginModules,
    LanguagesModule,

    // Notifications and audit
    NotificationsModule,
    AdminAuditModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
