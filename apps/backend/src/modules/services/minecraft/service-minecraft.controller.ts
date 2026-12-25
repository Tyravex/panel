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
import type { SaveMinecraftConfiguration } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceMinecraftService } from './service-minecraft.service';

@Controller('services/:id/minecraft')
@UseGuards(JwtAuthGuard)
export class ServiceMinecraftController {
  constructor(private readonly minecraft: ServiceMinecraftService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    return this.minecraft.get(id, request.user.id);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  save(
    @Param('id') id: string,
    @Req() request: { user: { id: number } },
    @Body() input: SaveMinecraftConfiguration,
  ) {
    return this.minecraft.save(request.user.id, id, input, request.user.id);
  }
}

@Controller('admin/services/:id/minecraft')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceMinecraftController {
  constructor(private readonly minecraft: ServiceMinecraftService) {}
  @Get()
  @Permissions('service:read:any')
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string) {
    return this.minecraft.get(id);
  }
  @Patch()
  @Permissions('service:read:any', 'service:manage:any')
  @Header('Cache-Control', 'no-store')
  save(
    @Param('id') id: string,
    @Req() request: { user: { id: number } },
    @Body() input: SaveMinecraftConfiguration,
  ) {
    return this.minecraft.save(request.user.id, id, input);
  }
}
