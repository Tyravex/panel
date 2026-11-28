import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { NodeServicesService } from './node-services.service';

@Controller('nodes/:id/services')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NodeServicesController {
  constructor(private readonly services: NodeServicesService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('node:read', 'service:read:any')
  list(@Param('id') id: string, @Query() query: Record<string, unknown>) {
    return this.services.list(id, query);
  }
}
