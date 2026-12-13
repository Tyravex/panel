import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { ConfigurationCoreModule } from '@/modules/system-settings/configuration-core.module';
import { SetupOnboardingModule } from '../onboarding/setup-onboarding.module';
import { SetupSecurityController } from './setup-security.controller';

@Module({
  imports: [AuthModule, ConfigurationCoreModule, SetupOnboardingModule],
  controllers: [SetupSecurityController],
})
export class SetupSecurityModule {}
