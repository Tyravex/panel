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
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import type {
  NativePluginInstallOptions,
  NativePluginUpgradeOptions,
} from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { FunctionalPluginInstallerService } from './functional-plugin-installer.service';

class ConfirmLocalPluginDto {
  @IsString() @MaxLength(100) confirmation!: string;
}
class InstallLocalPluginDto
  extends ConfirmLocalPluginDto
  implements NativePluginInstallOptions
{
  @IsOptional() @IsBoolean() startDisabled?: boolean;
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  expectedVersion?: string;
}
class UpgradeLocalPluginDto
  extends ConfirmLocalPluginDto
  implements NativePluginUpgradeOptions
{
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  expectedVersion?: string;
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  expectedInstalledVersion?: string;
}
class UninstallLocalPluginDto extends ConfirmLocalPluginDto {
  @IsBoolean() deleteData!: boolean;
}
@Controller('admin/local-plugins')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FunctionalPluginController {
  constructor(private readonly installer: FunctionalPluginInstallerService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('plugin:read')
  catalog() {
    return this.installer.localCatalog();
  }
  @Post(':id/install') @Permissions('plugin:read', 'plugin:manage') install(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Body() body: InstallLocalPluginDto,
  ) {
    if (body.expectedVersion === undefined && body.startDisabled === undefined)
      return this.installer.install(id, req.user.id, body.confirmation);
    return this.installer.install(id, req.user.id, body.confirmation, body);
  }
  @Post(':id/upgrade') @Permissions('plugin:read', 'plugin:manage') upgrade(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Body() body: UpgradeLocalPluginDto,
  ) {
    if (
      body.expectedVersion === undefined &&
      body.expectedInstalledVersion === undefined
    )
      return this.installer.upgrade(id, req.user.id, body.confirmation);
    return this.installer.upgrade(id, req.user.id, body.confirmation, body);
  }
  @Post(':id/uninstall') @Permissions('plugin:read', 'plugin:delete') uninstall(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Body() body: UninstallLocalPluginDto,
  ) {
    return this.installer.uninstall(
      id,
      req.user.id,
      body.confirmation,
      body.deleteData,
    );
  }
}
