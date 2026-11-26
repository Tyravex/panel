import {
  Controller,
  Post,
  Get,
  Res,
  Req,
  Body,
  UseGuards,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegistrationSettingsService } from './registration-settings.service';
import { RegistrationRateLimitGuard } from './guards/registration-rate-limit.guard';
import { Response, Request } from 'express';
import { AuthLoginRequest, type UserDTO } from '@shared/types';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { validateRegistrationInput } from './registration-input.validator';
import { MfaService } from './security/mfa.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly registrationSettings?: RegistrationSettingsService,
    @Optional() private readonly mfa?: MfaService,
  ) {}

  @Get('registration-settings')
  async registrationStatus() {
    return {
      enabled: await this.registrationSettings?.isRegistrationEnabled(),
    };
  }

  @UseGuards(RegistrationRateLimitGuard)
  @Post('register')
  async register(@Body() body: any) {
    // Check the stored setting before any user creation attempt.
    if (!(await this.registrationSettings?.isRegistrationEnabled())) {
      throw new ForbiddenException('Public registration is disabled');
    }
    const validated = validateRegistrationInput(body);
    return this.authService.register(
      validated.username,
      validated.email,
      validated.password,
      validated.firstName,
      validated.lastName,
    );
  }

  @Post('login')
  async login(
    @Body() body: AuthLoginRequest,
    @Res({ passthrough: true }) res: Response,
    @Req() request?: Request,
  ) {
    if (
      !body ||
      typeof body.usernameOrEmail !== 'string' ||
      !body.usernameOrEmail.trim() ||
      body.usernameOrEmail.length > 320 ||
      typeof body.password !== 'string' ||
      !body.password ||
      body.password.length > 128
    ) {
      throw new BadRequestException('Missing usernameOrEmail or password');
    }
    const user = await this.authService.validateUser(
      body.usernameOrEmail,
      body.password,
    );
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const challenge = await this.mfa?.beginLogin(user.id);
    if (challenge) return challenge;
    const { access_token, refresh_token } = request
      ? await this.authService.login(user, {
          ipAddress: request.ip ?? request.socket?.remoteAddress,
          userAgent: request.get?.('user-agent'),
        })
      : await this.authService.login(user);
    res.cookie('access_token', access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    res.cookie('refresh_token', refresh_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return { success: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: Request & { user: UserDTO }) {
    return req.user;
  }

  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken: unknown = (
      req.cookies as Record<string, unknown> | undefined
    )?.refresh_token;
    if (typeof refreshToken !== 'string' || !refreshToken)
      throw new UnauthorizedException('No refresh token');
    const { access_token } = await this.authService.refreshToken(refreshToken);
    res.cookie('access_token', access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return { success: true };
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken: unknown = (
      req.cookies as Record<string, unknown> | undefined
    )?.refresh_token;
    const accessToken: unknown = (
      req.cookies as Record<string, unknown> | undefined
    )?.access_token;
    try {
      if (typeof refreshToken === 'string' && refreshToken) {
        try {
          await this.authService.logout(refreshToken);
          return { message: 'Logged out successfully' };
        } catch (error) {
          if (!(error instanceof UnauthorizedException)) throw error;
        }
      }
      if (typeof accessToken === 'string' && accessToken) {
        await this.authService.logoutWithAccessToken(accessToken);
      }
      return { message: 'Logged out successfully' };
    } finally {
      res.clearCookie('access_token');
      res.clearCookie('refresh_token');
    }
  }
}
