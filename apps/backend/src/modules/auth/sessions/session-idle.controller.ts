import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { JWTPayload } from '@shared/types';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { SessionIdleService } from './session-idle.service';
interface SessionRequest {
  user: { id: number };
  cookies?: Record<string, string>;
  headers: { authorization?: string };
}
@Controller()
@UseGuards(JwtAuthGuard)
export class SessionIdleController {
  constructor(
    private readonly idle: SessionIdleService,
    private readonly jwt: JwtService,
  ) {}
  private id(req: SessionRequest) {
    const token =
      req.cookies?.access_token ??
      req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) throw new UnauthorizedException();
    const payload = this.jwt.verify<JWTPayload>(token);
    if (
      payload.tokenType !== 'access' ||
      Number(payload.sub) !== req.user.id ||
      typeof payload.sid !== 'string'
    )
      throw new UnauthorizedException();
    return payload.sid as string;
  }
  @Get('user/session-timeout') read(@Req() req: SessionRequest) {
    return this.idle.read(req.user.id, this.id(req));
  }
  @Patch('user/session-timeout') save(
    @Req() req: SessionRequest,
    @Body() body: unknown,
  ) {
    return this.idle.save(req.user.id, this.id(req), body);
  }
  @Post('auth/activity') activity(@Req() req: SessionRequest) {
    return this.idle.activity(req.user.id, this.id(req));
  }
}
