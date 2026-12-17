import {
  Body,
  Controller,
  Header,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { mapPluginInstallError } from '../../installation/plugin-install-error.mapper';
import { PluginCatalogInstallDto } from './plugin-catalog-install.dto';
import { PluginCatalogInstallService } from './plugin-catalog-install.service';

@Controller('admin/plugins')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('plugin:read', 'plugin:manage')
export class PluginCatalogInstallController {
  constructor(private readonly installer: PluginCatalogInstallService) {}

  @Post(':id/catalog-install')
  @Header('Cache-Control', 'no-store')
  async install(
    @Param('id') id: string,
    @Body() input: PluginCatalogInstallDto,
  ) {
    try {
      return await this.installer.install(id, input);
    } catch (error) {
      throw mapPluginInstallError(error);
    }
  }
}
