import { MethodsNoStoreInterceptor } from './methods-no-store.interceptor';
import type { Request, Response } from 'express';
import { assertMethodOrigin, browserBinding } from './method-policy';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { AccountMethodsService } from './account-methods.service';
import { PasskeysService } from './passkeys.service';
import { OAuthLoginService } from './oauth-login.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import {
  authenticatedSessionId,
  SensitiveActionsService,
} from '../security/sensitive-actions.service';
import { MfaService } from '../security/mfa.service';
import { fields, type ActorRequest } from './method-input';
@Controller('user/security/login-methods')
@UseGuards(JwtAuthGuard)
@UseInterceptors(MethodsNoStoreInterceptor)
export class AccountMethodsController {
  constructor(
    private readonly accounts: AccountMethodsService,
    private readonly passkeys: PasskeysService,
    private readonly oauth: OAuthLoginService,
    private readonly sensitive: SensitiveActionsService,
    private readonly mfa: MfaService,
  ) {}
  @Get()
  list(@Req() req: ActorRequest) {
    return this.accounts.list(req.user.id);
  }
  private async confirm(req: ActorRequest, body: Record<string, unknown>) {
    assertMethodOrigin(req);
    await this.sensitive.verifyPassword(req.user.id, body.confirmationPassword);
    await this.mfa.verifySensitiveAction(req.user.id, body.code);
  }
  @Post('passkeys/options')
  async options(
    @Req() req: ActorRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    const body = fields(input, ['name', 'confirmationPassword', 'code']);
    assertMethodOrigin(req);
    await this.mfa.verifySensitiveAction(req.user.id, body.code);
    return this.passkeys.registration(
      req.user.id,
      authenticatedSessionId(req, req.user.id),
      body.confirmationPassword,
      browserBinding(req, res),
      body.name,
    );
  }
  @Post('passkeys/verify')
  verify(@Req() req: ActorRequest, @Body() input: unknown) {
    assertMethodOrigin(req);
    const body = fields(input, ['token', 'credential']);
    return this.passkeys.register(
      req.user.id,
      authenticatedSessionId(req, req.user.id),
      body.token,
      body.credential as RegistrationResponseJSON,
      browserBinding(req),
    );
  }
  @Post('providers/:id/link')
  async link(
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    const body = fields(input, ['confirmationPassword', 'code']);
    await this.confirm(req, body);
    return this.oauth.begin(
      id,
      browserBinding(req, res),
      req.user.id,
      authenticatedSessionId(req, req.user.id),
    );
  }
  @Delete(':kind/:id')
  async remove(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Req() req: ActorRequest,
    @Body() input: unknown,
  ) {
    const body = fields(input, ['confirmationPassword', 'code']);
    await this.confirm(req, body);
    return this.accounts.remove(req.user.id, kind, id);
  }
}
