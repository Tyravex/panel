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
import { NodeNetworkService } from './node-network.service';
import { ServiceNetworkConfigurationService } from './service-network-configuration.service';
type Actor = { user: { id: number; permissions: string[] } };

@Controller('admin/nodes/:id/network')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NodeNetworkController {
  constructor(private readonly network: NodeNetworkService) {}
  @Get()
  @Permissions('node:read', 'network:read')
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string, @Req() req: Actor) {
    return this.network.get(
      id,
      req.user.permissions.includes('service:read:any'),
    );
  }
  @Patch('connection')
  @Permissions('node:read', 'node:manage', 'network:manage')
  host(@Param('id') id: string, @Req() req: Actor, @Body() body: unknown) {
    return this.network.host(req.user.id, id, body);
  }
  @Post('pools')
  @Permissions('node:read', 'node:manage', 'network:manage')
  pool(@Param('id') id: string, @Req() req: Actor, @Body() body: unknown) {
    return this.network.pool(req.user.id, id, body);
  }
  @Patch('pools/:poolId')
  @Permissions('node:read', 'node:manage', 'network:manage')
  toggle(
    @Param('id') id: string,
    @Param('poolId') poolId: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.network.togglePool(req.user.id, id, poolId, body);
  }
  @Delete('pools/:poolId')
  @Permissions('node:read', 'node:manage', 'network:manage')
  removePool(
    @Param('id') id: string,
    @Param('poolId') poolId: string,
    @Req() req: Actor,
  ) {
    return this.network.removePool(req.user.id, id, poolId);
  }
  @Post('reservations')
  @Permissions(
    'node:read',
    'node:manage',
    'service:read:any',
    'service:manage:any',
    'network:manage',
  )
  reserve(@Param('id') id: string, @Req() req: Actor, @Body() body: unknown) {
    return this.network.reserve(req.user.id, id, body);
  }
  @Delete('reservations/:reservationId')
  @Permissions(
    'node:read',
    'node:manage',
    'service:read:any',
    'service:manage:any',
    'network:manage',
  )
  release(
    @Param('id') id: string,
    @Param('reservationId') reservationId: string,
    @Req() req: Actor,
  ) {
    return this.network.release(req.user.id, id, reservationId);
  }
}
@Controller('services/:id/network')
@UseGuards(JwtAuthGuard)
export class ServiceNetworkController {
  constructor(
    private readonly network: NodeNetworkService,
    private readonly configuration: ServiceNetworkConfigurationService,
  ) {}
  @Patch()
  configure(@Param('id') id: string, @Req() req: Actor, @Body() body: unknown) {
    return this.configuration.save(req.user.id, id, body, req.user.id);
  }
  @Get() @Header('Cache-Control', 'no-store') get(
    @Param('id') id: string,
    @Req() req: Actor,
  ) {
    return this.network.service(id, req.user.id);
  }
}
@Controller('admin/services/:id/network')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceNetworkController {
  constructor(
    private readonly network: NodeNetworkService,
    private readonly configuration: ServiceNetworkConfigurationService,
  ) {}
  @Patch()
  @Permissions('service:read:any', 'service:manage:any', 'network:manage')
  configure(@Param('id') id: string, @Req() req: Actor, @Body() body: unknown) {
    return this.configuration.save(req.user.id, id, body);
  }
  @Get()
  @Permissions('service:read:any', 'network:read')
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string) {
    return this.network.service(id);
  }
}
