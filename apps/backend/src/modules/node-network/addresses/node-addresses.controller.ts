import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { NodeAddressesService } from './node-addresses.service';

@Controller('admin/nodes/:id/network/addresses')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NodeAddressesController {
  constructor(private readonly addresses: NodeAddressesService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('node:read', 'network:read')
  list(@Param('id') nodeId: string) {
    return this.addresses.list(nodeId);
  }
  @Post()
  @Permissions('node:read', 'node:manage', 'network:manage')
  add(
    @Param('id') nodeId: string,
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
  ) {
    return this.addresses.save(req.user.id, nodeId, body);
  }
  @Patch(':addressId')
  @Permissions('node:read', 'node:manage', 'network:manage')
  update(
    @Param('id') nodeId: string,
    @Param('addressId') id: string,
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
  ) {
    return this.addresses.save(req.user.id, nodeId, body, id);
  }
  @Delete(':addressId')
  @Permissions('node:read', 'node:manage', 'network:manage')
  remove(
    @Param('id') nodeId: string,
    @Param('addressId') id: string,
    @Req() req: { user: { id: number } },
  ) {
    return this.addresses.remove(req.user.id, nodeId, id);
  }
}
