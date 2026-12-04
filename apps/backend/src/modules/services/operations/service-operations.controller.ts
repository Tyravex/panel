import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceOperationsService } from './service-operations.service';
import { nodeBearer } from '../sftp/node-bearer';
type Actor = { user: { id: number } };
@Controller('services/:id/operations')
@UseGuards(JwtAuthGuard)
export class ServiceOperationsController {
  constructor(private readonly operations: ServiceOperationsService) {}
  @Get() @Header('Cache-Control', 'no-store') read(
    @Req() r: Actor,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.operations.read(r.user.id, id, false, cursor);
  }
  @Patch('restart-policy') update(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.operations.update(r.user.id, id, input);
  }
}
@Controller('admin/services/:id/operations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceOperationsController {
  constructor(private readonly operations: ServiceOperationsService) {}
  @Get()
  @Permissions('service:read:any')
  @Header('Cache-Control', 'no-store')
  read(
    @Req() r: Actor,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.operations.read(r.user.id, id, true, cursor);
  }
  @Patch('restart-policy') @Permissions('service:manage:any') update(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.operations.update(r.user.id, id, input, true);
  }
}
@Controller('agent/nodes/:nodeId/operations')
export class AgentServiceOperationsController {
  constructor(private readonly operations: ServiceOperationsService) {}
  @Get('policies') @Header('Cache-Control', 'no-store') policies(
    @Req() r: Request,
    @Param('nodeId') node: string,
  ) {
    return this.operations.nodePolicies(node, nodeBearer(r));
  }
  @Post('events') events(
    @Req() r: Request,
    @Param('nodeId') node: string,
    @Body() input: unknown,
  ) {
    return this.operations.ingest(node, nodeBearer(r), input);
  }
}
