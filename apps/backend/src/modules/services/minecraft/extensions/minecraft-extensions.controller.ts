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
  ) {
    return this.extensions.search(
      id,
      request.user.id,
      typeof query === 'string' ? query : '',
      this.admin(request),
      request.user.permissions,
    );
  }
  @Post('plan') plan(
    @Param('id') id: string,
    @Body() input: { projectId?: unknown },
    @Req() request: Actor,
  ) {
    return this.extensions.prepare(
      id,
      request.user.id,
      input?.projectId,
      this.admin(request),
      request.user.permissions,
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
