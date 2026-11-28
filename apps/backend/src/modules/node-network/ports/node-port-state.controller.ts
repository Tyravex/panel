import { Body, Controller, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { NodePortStateService } from './node-port-state.service';

@Controller('admin/nodes/:id/network/pools/:poolId/ports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NodePortStateController {
  constructor(private readonly ports: NodePortStateService) {}
  @Patch(':port')
  @Permissions('node:read', 'node:manage', 'network:manage')
  change(
    @Param('id') id: string,
    @Param('poolId') poolId: string,
    @Param('port') port: string,
    @Body() body: unknown,
    @Req() req: { user: { id: number } },
  ) {
    return this.ports.change(req.user.id, id, poolId, port, body);
  }
}
