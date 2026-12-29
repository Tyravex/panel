import { Module } from '@nestjs/common';
import { HytaleAuthorizationController } from './hytale/hytale-authorization.controller';
import { HytaleAuthorizationService } from './hytale/hytale-authorization.service';
import { HytaleOAuthClient } from './hytale/hytale-oauth.client';
import { GameConfigurationController } from './game-configuration.controller';

/** Game-specific credentials remain outside generic environment and service DTOs. */
@Module({
  controllers: [HytaleAuthorizationController, GameConfigurationController],
  providers: [HytaleAuthorizationService, HytaleOAuthClient],
  exports: [HytaleAuthorizationService],
})
export class ServiceGamesModule {}
