import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import {
  authenticatedSessionId,
  SensitiveActionsService,
} from './sensitive-actions.service';
import { SessionSecurityService } from './session-security.service';

type AccountRequest = Request & { user: { id: number } };
@Controller('user/security/sessions')
@UseGuards(JwtAuthGuard)
export class SessionSecurityController {
  constructor(
    private readonly sessions: SessionSecurityService,
    private readonly sensitive: SensitiveActionsService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: AccountRequest) {
    return this.sessions.list(
      request.user.id,
      authenticatedSessionId(request, request.user.id),
    );
  }
  @Delete(':id')
  async revoke(
    @Param('id') id: string,
    @Body() body: { confirmationPassword?: unknown },
    @Req() request: AccountRequest,
  ) {
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    return this.sessions.revoke(
      request.user.id,
      id,
      authenticatedSessionId(request, request.user.id),
    );
  }
  @Post('revoke-others')
  async revokeOthers(
    @Body() body: { confirmationPassword?: unknown },
    @Req() request: AccountRequest,
  ) {
    await this.sensitive.verifyPassword(
      request.user.id,
      body?.confirmationPassword,
    );
    return this.sessions.revokeOthers(
      request.user.id,
      authenticatedSessionId(request, request.user.id),
    );
  }
}
