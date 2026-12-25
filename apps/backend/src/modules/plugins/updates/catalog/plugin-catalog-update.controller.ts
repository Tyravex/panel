import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { mapPluginInstallError } from '../../installation/plugin-install-error.mapper';
import {
  PluginCatalogPreviewDto,
  PluginCatalogUpdateDto,
} from './plugin-catalog-update.dto';
import { PluginCatalogUpdateService } from './plugin-catalog-update.service';

@Controller('admin/plugins')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('plugin:read', 'plugin:manage')
export class PluginCatalogUpdateController {
  constructor(private readonly updates: PluginCatalogUpdateService) {}

  @Get('updates/catalog')
  @Permissions('plugin:read')
  @Header('Cache-Control', 'no-store')
  check() {
    return this.updates.check();
  }

  @Post(':id/catalog-update-preview')
  @Header('Cache-Control', 'no-store')
  async preview(
    @Param('id') id: string,
    @Body() input: PluginCatalogPreviewDto,
  ) {
    try {
      return await this.updates.preview(id, input.repositoryId);
    } catch (error) {
      throw mapPluginInstallError(error);
    }
  }

  @Post(':id/catalog-update')
  @Header('Cache-Control', 'no-store')
  async update(
    @Param('id') id: string,
    @Body() input: PluginCatalogUpdateDto,
    @Req() request: { user: { id: number } },
  ) {
    try {
      return await this.updates.update(request.user.id, id, input);
    } catch (error) {
      throw mapPluginInstallError(error);
    }
  }
}
