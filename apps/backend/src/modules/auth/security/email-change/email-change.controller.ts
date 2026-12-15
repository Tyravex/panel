import {
  Body,
  Controller,
  Delete,
  Header,
  HttpException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { RegistrationRateLimitStore } from '../../registration-rate-limit.store';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { EmailChangeService } from './email-change.service';
@Controller('user/security/email/change')
@UseGuards(JwtAuthGuard)
export class EmailChangeController {
  constructor(private readonly service: EmailChangeService) {}
  @Post() @Header('Cache-Control', 'no-store') request(
    @Req() r: { user: { id: number } },
    @Body() input: unknown,
  ) {
    return this.service.request(r.user.id, input);
  }
  @Delete(':id') cancel(
    @Req() r: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return this.service.cancel(r.user.id, id);
  }
}
@Controller('auth/email-change')
export class EmailChangeConfirmationController {
  constructor(
    private readonly service: EmailChangeService,
    private readonly limits: RegistrationRateLimitStore,
  ) {}
  @Post('complete') @Header('Cache-Control', 'no-store') async complete(
    @Body() input: unknown,
    @Req() request: Request,
  ) {
    if (
      !(
        await this.limits.consumeBucket(
          'email-change-confirm',
          request.ip ?? request.socket?.remoteAddress ?? 'unknown',
          30,
          900,
        )
      ).allowed
    )
      throw new HttpException('ACCOUNT_API_RATE_LIMITED', 429);
    return this.service.complete(input);
  }
}
