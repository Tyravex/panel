import { Controller, Get, Header, NotFoundException, Param, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceBotIdentityService } from './service-bot-identity.service';

@Controller('services/:id/bot-identity') @UseGuards(JwtAuthGuard)
export class ServiceBotIdentityController {
  constructor(private readonly identity: ServiceBotIdentityService) {}
  @Get() @Header('Cache-Control', 'no-store') async get(@Req() req: { user: { id: number } }, @Param('id') id: string) {
    const value = await this.identity.get(req.user.id, id);
    return value ? { name: value.name, platform: value.platform, avatarVersion: value.version ?? null } : null;
  }
  @Get('avatar') @Header('Cache-Control', 'private, no-store') async avatar(@Req() req: { user: { id: number } }, @Param('id') id: string, @Res() response: Response) {
    const value = await this.identity.get(req.user.id, id);
    if (!value?.avatar || !value.mime) throw new NotFoundException('Avatar unavailable');
    response.setHeader('Content-Type', value.mime); response.setHeader('X-Content-Type-Options', 'nosniff'); response.send(value.avatar);
  }
}
