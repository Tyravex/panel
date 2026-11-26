import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ConfigurationRepository } from '../configuration/configuration.repository';

@Controller('admin/service-resource-presets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ResourcePresetsController {
  constructor(private readonly configuration: ConfigurationRepository) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:read:any')
  async list() {
    return (await this.configuration.read('resources')).value.presets;
  }
}
