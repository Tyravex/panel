import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { MinecraftExtensionsService } from './minecraft-extensions.service';
import type {
  MinecraftExtensionKind,
  MinecraftExtensionSort,
} from '@shared/types';
type Actor = { user: { id: number; permissions?: string[] } };

@Controller([
  'services/:id/minecraft-extensions',
  'admin/services/:id/minecraft-extensions',
])
@UseGuards(JwtAuthGuard)
export class MinecraftExtensionsController {
  constructor(private readonly extensions: MinecraftExtensionsService) {}
  private admin(request: Actor & { originalUrl?: string }) {
    return request.originalUrl?.startsWith('/admin/') === true;
  }
  @Get() @Header('Cache-Control', 'no-store') view(
    @Param('id') id: string,
    @Req() request: Actor,
  ) {
    return this.extensions.view(
      id,
      request.user.id,
      this.admin(request),
      request.user.permissions,
    );
  }
  @Get('search') @Header('Cache-Control', 'no-store') search(
    @Param('id') id: string,
    @Query('q') query: string,
    @Req() request: Actor,
    @Query('kind') kind?: MinecraftExtensionKind,
    @Query('offset') offset?: string,
    @Query('sort') sort?: MinecraftExtensionSort,
  ) {
    return this.extensions.search(
      id,
      request.user.id,
      typeof query === 'string' ? query : '',
      this.admin(request),
      request.user.permissions,
      { kind, offset: offset === undefined ? 0 : Number(offset), sort },
    );
  }
  @Get('projects/:projectId/versions')
  @Header('Cache-Control', 'no-store')
  versions(
    @Param('id') id: string,
    @Param('projectId') projectId: string,
    @Req() request: Actor,
  ) {
    return this.extensions.versions(
      id,
      request.user.id,
      projectId,
      this.admin(request),
      request.user.permissions,
    );
  }
  @Post('management-plan') manage(
    @Param('id') id: string,
    @Body() input: { action?: unknown; target?: unknown },
    @Req() request: Actor,
  ) {
    return this.extensions.manage(
      id,
      request.user.id,
      input?.action,
      input?.target,
      this.admin(request),
      request.user.permissions,
    );
  }
  @Post('plan') plan(
    @Param('id') id: string,
    @Body() input: { projectId?: unknown; versionId?: unknown },
    @Req() request: Actor,
  ) {
    return this.extensions.prepare(
      id,
      request.user.id,
      input?.projectId,
      this.admin(request),
      request.user.permissions,
      input?.versionId,
    );
  }
  @Post('apply') apply(
    @Param('id') id: string,
    @Body() input: { planId?: unknown; confirmation?: unknown },
    @Req() request: Actor,
  ) {
    return this.extensions.apply(
      id,
      request.user.id,
      input?.planId,
      input?.confirmation,
      this.admin(request),
      request.user.permissions,
    );
  }
}
