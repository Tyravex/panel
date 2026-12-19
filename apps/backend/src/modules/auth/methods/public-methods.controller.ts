import { MethodsNoStoreInterceptor } from './methods-no-store.interceptor';
import type { Request, Response } from 'express';
import {
  assertMethodOrigin,
  browserBinding,
  methodOrigin,
} from './method-policy';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { fields } from './method-input';
import { RegistrationRateLimitStore } from '../registration-rate-limit.store';
import { MethodSettingsService } from './method-settings.service';
import { AccountMethodsService } from './account-methods.service';
import { PasskeysService } from './passkeys.service';
import { OAuthLoginService } from './oauth-login.service';
import { MethodLoginService } from './method-login.service';
@Controller('auth/methods')
@UseInterceptors(MethodsNoStoreInterceptor)
export class PublicMethodsController {
  constructor(
    private readonly settings: MethodSettingsService,
    private readonly accounts: AccountMethodsService,
    private readonly passkeys: PasskeysService,
    private readonly oauth: OAuthLoginService,
    private readonly login: MethodLoginService,
    private readonly limits: RegistrationRateLimitStore,
  ) {}
  @Get()
  async available() {
    const settings = await this.settings.read();
    return {
      passkeys: settings.enabled && settings.ready,
      providers: (await this.accounts.providers())
        .filter((provider) => provider.enabled && provider.ready)
        .map(({ id, name }) => ({ id, name })),
    };
  }
  private async limit(request: Request, checkOrigin = true) {
    if (checkOrigin) assertMethodOrigin(request);
    const result = await this.limits.consumeBucket(
      'login-method',
      request.ip ?? request.socket.remoteAddress ?? 'unknown',
      30,
      900,
    );
    if (!result.allowed)
      throw new BadRequestException('LOGIN_METHOD_RATE_LIMITED');
  }
  @Post('passkeys/options')
  async options(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.limit(req);
    return this.passkeys.authentication(browserBinding(req, res));
  }
  @Post('passkeys/verify')
  async verify(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    await this.limit(req);
    const body = fields(input, ['token', 'credential']);
    return this.passkeys.authenticate(
      body.token,
      body.credential as AuthenticationResponseJSON,
      browserBinding(req),
      req,
      res,
    );
  }
  @Post('providers/:id/start')
  async start(
    @Param('id') id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.limit(req);
    return this.oauth.begin(id, browserBinding(req, res));
  }
  @Get('providers/:id/callback')
  async callback(
    @Param('id') id: string,
    @Query('state') state: unknown,
    @Query('code') code: unknown,
    @Query('iss') issuer: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    try {
      await this.limit(req, false);
      return res.redirect(
        303,
        await this.oauth.callback(
          id,
          state,
          code,
          browserBinding(req),
          req,
          issuer,
        ),
      );
    } catch {
      return res.redirect(303, `${methodOrigin().origin}/login#method-error`);
    }
  }
  @Post('result')
  async result(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    await this.limit(req);
    const body = fields(input, ['token']);
    return this.oauth.result(body.token, browserBinding(req), req, res);
  }
  @Post('mfa')
  async mfa(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() input: unknown,
  ) {
    await this.limit(req);
    const body = fields(input, ['challengeToken', 'code']);
    return this.login.verifyMfa(
      body.challengeToken,
      body.code,
      browserBinding(req),
      req,
      res,
    );
  }
}
