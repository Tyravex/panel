import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { authenticatedSessionId } from './sensitive-actions.service';
import { MfaService } from './mfa.service';
import { AuthService } from '../auth.service';

type AccountRequest = Request & { user: { id: number; username: string } };
@Controller('user/security/mfa')
@UseGuards(JwtAuthGuard)
export class AccountMfaController {
  constructor(private readonly mfa: MfaService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  status(@Req() request: AccountRequest) {
    return this.mfa.status(request.user.id);
  }
  @Post('setup')
  @Header('Cache-Control', 'no-store')
  setup(
    @Req() request: AccountRequest,
    @Body() body: { confirmationPassword?: unknown },
  ) {
    return this.mfa.setup(
      request.user.id,
      body?.confirmationPassword,
      request.user.username,
    );
  }
  @Post('confirm')
  @Header('Cache-Control', 'no-store')
  confirm(@Req() request: AccountRequest, @Body() body: { code?: unknown }) {
    return this.mfa.confirm(
      request.user.id,
      authenticatedSessionId(request, request.user.id),
      body?.code,
    );
  }
  @Post('disable')
  @Header('Cache-Control', 'no-store')
  async disable(
    @Req() request: AccountRequest,
    @Body() body: { confirmationPassword?: unknown; code?: unknown },
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.mfa.disable(
      request.user.id,
      body?.confirmationPassword,
      body?.code,
    );
    response.clearCookie('access_token');
    response.clearCookie('refresh_token');
    return result;
  }
  @Post('recovery-codes')
  @Header('Cache-Control', 'no-store')
  regenerate(
    @Req() request: AccountRequest,
    @Body() body: { confirmationPassword?: unknown; code?: unknown },
  ) {
    return this.mfa.regenerate(
      request.user.id,
      body?.confirmationPassword,
      body?.code,
    );
  }
}
@Controller('auth/mfa')
export class MfaLoginController {
  constructor(
    private readonly mfa: MfaService,
    private readonly auth: AuthService,
  ) {}
  @Post('verify')
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() body: { challengeToken?: unknown; code?: unknown },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const userId = await this.mfa.completeLogin(
      body?.challengeToken,
      body?.code,
    );
    const user = await this.auth.authenticatedUser(userId);
    const tokens = await this.auth.login(user, {
      ipAddress: request.ip ?? request.socket.remoteAddress,
      userAgent: request.get('user-agent'),
      mfaVerifiedAt: new Date(),
    });
    const options = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
    };
    response.cookie('access_token', tokens.access_token, options);
    response.cookie('refresh_token', tokens.refresh_token, options);
    return { success: true };
  }
}
