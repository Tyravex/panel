import { PluginRuntimeModule } from '@/modules/plugins/sdk/plugin-runtime.module';
import { MethodChallengesService } from './methods/method-challenges.service';
import { MethodSettingsService } from './methods/method-settings.service';
import { MethodLoginService } from './methods/method-login.service';
import { PasskeysService } from './methods/passkeys.service';
import { OAuthLoginService } from './methods/oauth-login.service';
import { AccountMethodsService } from './methods/account-methods.service';
import { PublicMethodsController } from './methods/public-methods.controller';
import { AccountMethodsController } from './methods/account-methods.controller';
import { AdminMethodsController } from './methods/admin-methods.controller';
import { CredentialCoreModule } from '@/modules/account/credentials/credential-core.module';
import { EmailChangeService } from './security/email-change/email-change.service';
import {
  EmailChangeController,
  EmailChangeConfirmationController,
} from './security/email-change/email-change.controller';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { RegistrationSettingsService } from './registration-settings.service';
import { RegistrationSettingsController } from './registration-settings.controller';
import { RegistrationRateLimitGuard } from './guards/registration-rate-limit.guard';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { RegistrationRateLimitStore } from './registration-rate-limit.store';
import { SessionIdleController } from './sessions/session-idle.controller';
import { SessionIdleService } from './sessions/session-idle.service';
import { SensitiveActionsService } from './security/sensitive-actions.service';
import { SessionSecurityController } from './security/session-security.controller';
import { SessionSecurityService } from './security/session-security.service';
import { MfaService } from './security/mfa.service';
import {
  AccountMfaController,
  MfaLoginController,
} from './security/mfa.controller';
import { ConfigurationCoreModule } from '@/modules/system-settings/configuration-core.module';
import { AccountRecoveryService } from './security/account-recovery.service';
import {
  AccountRecoveryController,
  EmailVerificationController,
} from './security/account-recovery.controller';

@Module({
  imports: [
    CredentialCoreModule,
    PluginRuntimeModule,

    ConfigurationCoreModule,
    PassportModule,
    NotificationsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '1h' },
      }),
    }),
  ],
  controllers: [
    PublicMethodsController,
    AccountMethodsController,
    AdminMethodsController,
    EmailChangeController,
    EmailChangeConfirmationController,
    AuthController,
    RegistrationSettingsController,
    SessionIdleController,
    SessionSecurityController,
    AccountMfaController,
    MfaLoginController,
    AccountRecoveryController,
    EmailVerificationController,
  ],
  providers: [
    MethodChallengesService,
    MethodSettingsService,
    MethodLoginService,
    PasskeysService,
    OAuthLoginService,
    AccountMethodsService,
    EmailChangeService,
    AccountRecoveryService,
    MfaService,
    SessionSecurityService,
    SensitiveActionsService,
    SessionIdleService,
    AuthService,
    RegistrationSettingsService,
    RegistrationRateLimitGuard,
    JwtStrategy,
    JwtAuthGuard,
    PermissionsGuard,
    RegistrationRateLimitStore,
  ],
  exports: [
    JwtModule,
    JwtAuthGuard,
    RegistrationSettingsService,
    RegistrationRateLimitStore,
    SensitiveActionsService,
    MfaService,
    AccountRecoveryService,
  ],
})
export class AuthModule {}
