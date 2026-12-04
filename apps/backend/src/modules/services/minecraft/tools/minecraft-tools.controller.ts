import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { MinecraftToolsService } from './minecraft-tools.service';
type Actor = { user: { id: number; permissions?: string[] } };
@Controller('services/:id/minecraft-tools')
@UseGuards(JwtAuthGuard)
export class MinecraftToolsController {
  constructor(private readonly tools: MinecraftToolsService) {}
  @Get() @Header('Cache-Control', 'no-store') availability(
    @Param('id') id: string,
    @Req() r: Actor,
  ) {
    return this.tools.availability(id, r.user.id);
  }
  @Get('exports/:operationId') download(
    @Param('id') id: string,
    @Param('operationId') op: string,
    @Req() r: Actor,
    @Res() response: Response,
  ) {
    return this.tools.download(id, r.user.id, op, response);
  }
  @Get(':view') @Header('Cache-Control', 'no-store') read(
    @Param('id') id: string,
    @Param('view') view: string,
    @Req() r: Actor,
  ) {
    return this.tools.read(id, r.user.id, `minecraft.${view}.read`);
  }
  @Post(':operation') write(
    @Param('id') id: string,
    @Param('operation') operation: string,
    @Req() r: Actor,
    @Body() input: unknown,
  ) {
    return this.tools.write(id, r.user.id, `minecraft.${operation}`, input);
  }
}
@Controller('admin/services/:id/minecraft-tools')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminMinecraftToolsController {
  constructor(private readonly tools: MinecraftToolsService) {}
  @Get()
  @Permissions('service:read:any')
  @Header('Cache-Control', 'no-store')
  availability(@Param('id') id: string, @Req() r: Actor) {
    return this.tools.availability(id, r.user.id, true, r.user.permissions);
  }
  @Get('exports/:operationId') @Permissions('service:read:any') download(
    @Param('id') id: string,
    @Param('operationId') op: string,
    @Req() r: Actor,
    @Res() response: Response,
  ) {
    return this.tools.download(id, r.user.id, op, response, true);
  }
  @Get(':view')
  @Permissions('service:read:any')
  @Header('Cache-Control', 'no-store')
  read(@Param('id') id: string, @Param('view') view: string, @Req() r: Actor) {
    return this.tools.read(id, r.user.id, `minecraft.${view}.read`, true);
  }
  @Post(':operation') @Permissions('service:read:any') write(
    @Param('id') id: string,
    @Param('operation') operation: string,
    @Req() r: Actor,
    @Body() input: unknown,
  ) {
    return this.tools.write(
      id,
      r.user.id,
      `minecraft.${operation}`,
      input,
      true,
      r.user.permissions,
    );
  }
}
