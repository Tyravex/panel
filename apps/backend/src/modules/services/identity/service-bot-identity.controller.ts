import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceBotIdentityService } from './service-bot-identity.service';
import { botIdentitySelection } from './bot-identity.selection';

@Controller('services/:id/bot-identity')
@UseGuards(JwtAuthGuard)
export class ServiceBotIdentityController {
  constructor(private readonly identity: ServiceBotIdentityService) {}
  @Get() @Header('Cache-Control', 'no-store') async get(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ) {
    return this.identity.metadata(
      await this.identity.resolve(
        req.user.id,
        id,
        botIdentitySelection(query),
        query.refresh === '1',
      ),
    );
  }
  @Get('avatar') @Header('Cache-Control', 'private, no-store') async avatar(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Res() response: Response,
    @Query() query: Record<string, unknown>,
  ) {
    const value = (
      await this.identity.resolve(req.user.id, id, botIdentitySelection(query))
    ).identity;
    if (!value?.avatar || !value.mime)
      throw new NotFoundException('Avatar unavailable');
    response.setHeader('Content-Type', value.mime);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.send(value.avatar);
  }
}
