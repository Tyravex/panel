import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  HttpException,
  Injectable,
  Patch,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import { ChangePasswordService } from './change-password.service';

@Injectable()
export class PasswordChangeRateLimitGuard implements CanActivate {
  constructor(private readonly store: RegistrationRateLimitStore) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{ user: { id: number } }>();
    const result = await this.store.consume(`account-password:${req.user.id}`);
    if (!result.allowed) {
      context
        .switchToHttp()
        .getResponse<Response>()
        .setHeader('Retry-After', result.retryAfter);
      throw new HttpException('PASSWORD_CHANGE_RATE_LIMIT', 429);
    }
    return true;
  }
}

@Controller('user/security')
@UseGuards(JwtAuthGuard, PasswordChangeRateLimitGuard)
export class ChangePasswordController {
  constructor(private readonly passwords: ChangePasswordService) {}
  @Patch('password')
  async change(
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.passwords.change(req.user.id, body);
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
    return result;
  }
}
