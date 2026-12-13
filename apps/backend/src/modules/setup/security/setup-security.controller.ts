import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { securityKey } from '@/infrastructure/security/secret-vault';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { MailCredentialsService } from '@/modules/system-settings/mail/mail-credentials.service';
import { PanelMailService } from '@/modules/system-settings/mail/panel-mail.service';
import { SetupOnboardingOwnerGuard } from '../onboarding/setup-onboarding-owner.guard';

type ActorRequest = { user: { id: number; username: string } };
function fields(input: unknown, allowed: string[]): Record<string, unknown> {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !allowed.includes(key))
  )
    throw new BadRequestException('SETUP_SECURITY_INPUT_INVALID');
  return input as Record<string, unknown>;
}

@Controller('admin/setup/security')
@UseGuards(JwtAuthGuard, SetupOnboardingOwnerGuard)
export class SetupSecurityController {
  constructor(
    private readonly configuration: ConfigurationRepository,
    private readonly credentials: MailCredentialsService,
    private readonly sensitive: SensitiveActionsService,
    private readonly mail: PanelMailService,
  ) {}
  @Get('smtp-credential')
  @Header('Cache-Control', 'no-store')
  async smtpStatus() {
    const { value } = await this.configuration.read('mail');
    return this.credentials.status(value.host, value.username);
  }
  @Put('smtp-credential')
  async smtpSave(@Body() input: unknown, @Req() req: ActorRequest) {
    const body = fields(input, [
      'host',
      'username',
      'password',
      'confirmationPassword',
    ]);
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    return this.credentials.save(
      body.host,
      body.username,
      body.password,
      req.user,
    );
  }
  @Delete('smtp-credential')
  async smtpRemove(@Body() input: unknown, @Req() req: ActorRequest) {
    const body = fields(input, ['confirmationPassword']);
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    return this.credentials.remove(req.user);
  }
  @Post('smtp-connection')
  async smtpVerify(@Body() input: unknown, @Req() req: ActorRequest) {
    const body = fields(input, ['confirmationPassword']);
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    return this.mail.verifyConnection();
  }
  @Post('mfa-enrollment')
  async mfaEnrollment(@Body() input: unknown, @Req() req: ActorRequest) {
    const body = fields(input, ['confirmationPassword', 'expectedVersion']);
    if (
      !Number.isSafeInteger(body.expectedVersion) ||
      Number(body.expectedVersion) < 0
    )
      throw new BadRequestException('INVALID_CONFIGURATION_VERSION');
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    securityKey();
    const current = await this.configuration.read('security');
    // Enable enrollment only; existing policy and each account's MFA remain unchanged.
    return this.configuration.save(
      'security',
      { ...current.value, mfaEnabled: true },
      Number(body.expectedVersion),
      req.user,
    );
  }
}
