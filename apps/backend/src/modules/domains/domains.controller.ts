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
import { ServiceDomainsService } from './service-domains.service';
import { DomainReconcilerService } from './domain-reconciler.service';
import { DomainAdminService } from './domain-admin.service';

type Actor = { user: { id: number } };

@Controller('services/:serviceId/domains')
@UseGuards(JwtAuthGuard)
export class ServiceDomainsController {
  constructor(
    private readonly domains: ServiceDomainsService,
    private readonly reconciler: DomainReconcilerService,
  ) {}
  @Get() @Header('Cache-Control', 'no-store') list(
    @Param('serviceId') id: string,
    @Req() req: Actor,
  ) {
    return this.domains.list(id, req.user.id);
  }
  @Post() add(
    @Param('serviceId') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.domains.add(req.user.id, id, body, req.user.id);
  }
  @Post(':id/replace') replace(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.domains.add(req.user.id, serviceId, body, req.user.id, id);
  }
  @Patch(':id') edit(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.domains.edit(req.user.id, serviceId, id, body, req.user.id);
  }
  @Delete(':id') remove(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
  ) {
    return this.domains.remove(req.user.id, serviceId, id, req.user.id);
  }
  @Post(':id/check') check(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
  ) {
    return this.reconciler.check(serviceId, id, req.user.id, true);
  }
}

@Controller('admin/services/:serviceId/domains')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('service:read:any', 'service:manage:any')
export class AdminServiceDomainsController {
  constructor(
    private readonly domains: ServiceDomainsService,
    private readonly reconciler: DomainReconcilerService,
    private readonly admin: DomainAdminService,
  ) {}
  @Get() list(@Param('serviceId') id: string) {
    return this.domains.list(id);
  }
  @Post() add(
    @Param('serviceId') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.domains.add(req.user.id, id, body);
  }
  @Post(':id/replace') replace(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.domains.add(req.user.id, serviceId, body, undefined, id);
  }
  @Patch(':id') edit(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.domains.edit(req.user.id, serviceId, id, body);
  }
  @Delete(':id') remove(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
    @Req() req: Actor,
  ) {
    return this.domains.remove(req.user.id, serviceId, id);
  }
  @Post(':id/check') check(
    @Param('serviceId') serviceId: string,
    @Param('id') id: string,
  ) {
    return this.reconciler.check(serviceId, id, undefined, true);
  }
  @Patch('policy/entitlements') entitlements(
    @Param('serviceId') serviceId: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.admin.entitlements(req.user.id, serviceId, body);
  }
  @Get('policy/entitlements') policy(@Param('serviceId') serviceId: string) {
    return this.admin.getEntitlements(serviceId);
  }
  @Delete('policy/entitlements') resetPolicy(
    @Param('serviceId') serviceId: string,
    @Req() req: Actor,
  ) {
    return this.admin.resetEntitlements(req.user.id, serviceId);
  }
}

@Controller('admin/domains')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DomainAdministrationController {
  constructor(private readonly admin: DomainAdminService) {}
  @Get() @Permissions('settings:read', 'node:read') get() {
    return this.admin.get();
  }
  @Patch('settings') @Permissions('settings:manage') settings(
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.admin.saveSettings(req.user.id, body);
  }
  @Post('zones') @Permissions('settings:manage') createZone(
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.admin.saveZone(req.user.id, body);
  }
  @Patch('zones/:id') @Permissions('settings:manage') updateZone(
    @Param('id') id: string,
    @Req() req: Actor,
    @Body() body: unknown,
  ) {
    return this.admin.saveZone(req.user.id, body, id);
  }
  @Patch('nodes/:id/endpoint')
  @Permissions('node:read', 'node:manage')
  endpoint(@Param('id') id: string, @Req() req: Actor, @Body() body: unknown) {
    return this.admin.saveEndpoint(req.user.id, id, body);
  }
  @Get('nodes/:id/endpoint') @Permissions('node:read') nodeEndpoint(
    @Param('id') id: string,
  ) {
    return this.admin.nodeEndpoint(id);
  }
}
