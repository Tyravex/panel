import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { NetworkAdministrationService } from './network-administration.service';

@Controller('admin/network')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('node:read', 'network:read')
export class NetworkAdministrationController {
  constructor(private readonly network: NetworkAdministrationService) {}
  @Get('nodes') @Header('Cache-Control', 'no-store') nodes(
    @Query() query: Record<string, unknown>,
  ) {
    return this.network.nodes(query);
  }
  @Get('pools') @Header('Cache-Control', 'no-store') pools(
    @Query() query: Record<string, unknown>,
  ) {
    return this.network.pools(query);
  }
}
