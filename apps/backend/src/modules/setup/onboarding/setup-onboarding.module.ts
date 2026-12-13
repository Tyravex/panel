import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { PluginsModule } from '@/modules/plugins/plugins.module';
import { EggsModule } from '@/modules/eggs/eggs.module';
import { SetupOnboardingController } from './setup-onboarding.controller';
import { SetupOnboardingService } from './setup-onboarding.service';
import { OnboardingCatalogService } from './onboarding-catalog.service';
import { SetupOnboardingOwnerGuard } from './setup-onboarding-owner.guard';

/** Loaded only by the authenticated application, never by the minimal setup listener. */
@Module({
  imports: [PrismaModule, PluginsModule, EggsModule],
  controllers: [SetupOnboardingController],
  providers: [
    SetupOnboardingService,
    OnboardingCatalogService,
    SetupOnboardingOwnerGuard,
  ],
  exports: [SetupOnboardingOwnerGuard],
})
export class SetupOnboardingModule {}
