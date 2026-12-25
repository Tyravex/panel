import {
  BadRequestException,
  Controller,
  Header,
  Param,
  Post,
  Req,
  UnsupportedMediaTypeException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { mapPluginInstallError } from '../installation/plugin-install-error.mapper';
import { PluginUpdaterService } from './plugin-updater.service';

@Controller('admin/plugins')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('plugin:read', 'plugin:manage')
export class PluginUpdaterController {
  constructor(private readonly updater: PluginUpdaterService) {}
  private archive(request: Request): Buffer {
    if (!request.is('application/zip'))
      throw new UnsupportedMediaTypeException(
        'Only ZIP packages are supported',
      );
    if (!Buffer.isBuffer(request.body) || !request.body.length)
      throw new BadRequestException('A non-empty ZIP is required');
    return request.body;
  }
  @Post(':id/update-preview')
  @Header('Cache-Control', 'no-store')
  async preview(@Param('id') id: string, @Req() request: Request) {
    try {
      return await this.updater.preview(id, this.archive(request));
    } catch (error) {
      throw mapPluginInstallError(error);
    }
  }
  @Post(':id/update')
  @Header('Cache-Control', 'no-store')
  async update(
    @Param('id') id: string,
    @Req() request: Request & { user: { id: number } },
  ) {
    try {
      return await this.updater.update(
        request.user.id,
        id,
        this.archive(request),
        request.get('X-Plugin-Revision') ?? '',
        request.get('X-Plugin-Package-SHA256') ?? '',
      );
    } catch (error) {
      throw mapPluginInstallError(error);
    }
  }
}
