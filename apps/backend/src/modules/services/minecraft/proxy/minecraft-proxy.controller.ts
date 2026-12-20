import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { SaveMinecraftProxyConfiguration } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { MinecraftProxyService } from './minecraft-proxy.service';

@Controller('services/:id/minecraft-proxy')
@UseGuards(JwtAuthGuard)
export class MinecraftProxyController {
  constructor(private readonly proxy: MinecraftProxyService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string, @Req() req: { user: { id: number } }) {
    return this.proxy.get(id, req.user.id);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  save(
    @Param('id') id: string,
    @Body() input: SaveMinecraftProxyConfiguration,
    @Req() req: { user: { id: number } },
  ) {
    return this.proxy.save(id, input, req.user.id);
  }
}
@Controller('admin/services/:id/minecraft-proxy')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminMinecraftProxyController {
  constructor(private readonly proxy: MinecraftProxyService) {}
  @Get()
  @Permissions('service:read:any')
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string) {
    return this.proxy.get(id);
  }
  @Patch()
  @Permissions('service:read:any', 'service:manage:any')
  @Header('Cache-Control', 'no-store')
  save(
    @Param('id') id: string,
    @Body() input: SaveMinecraftProxyConfiguration,
    @Req() req: { user: { id: number } },
  ) {
    return this.proxy.save(id, input, undefined, req.user.id);
  }
}
