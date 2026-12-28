import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { NodeUpdateInventoryService } from './node-update-inventory.service';

@Controller('node-agent-updates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('node:read')
export class NodeUpdateInventoryController {
  constructor(private readonly inventory: NodeUpdateInventoryService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query('page') page?: string, @Query('search') search?: string) {
    return this.inventory.list(page, search);
  }
}
