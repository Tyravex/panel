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
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import type { PreviewSoftwareChange } from '@shared/types';
import { SoftwareViewService } from './software-view.service';
import { SoftwarePlanService } from './software-plan.service';
import { SoftwareOperationsService } from './software-operations.service';
type Actor = { user: { id: number; permissions?: string[] } };
@Controller('services/:id/software')
@UseGuards(JwtAuthGuard)
export class ServiceSoftwareController {
  constructor(
    private readonly views: SoftwareViewService,
    private readonly plans: SoftwarePlanService,
    private readonly operations: SoftwareOperationsService,
  ) {}
  @Get() @Header('Cache-Control', 'no-store') get(
    @Req() r: Actor,
    @Param('id') id: string,
  ) {
    return this.views.get(id, r.user.id);
  }
  @Post('preview') preview(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: PreviewSoftwareChange,
  ) {
    return this.plans.preview(r.user.id, id, input, r.user.id);
  }
  @Post('apply') apply(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.operations.apply(r.user.id, id, input, r.user.id);
  }
  @Post('detect') detect(@Req() r: Actor, @Param('id') id: string) {
    return this.operations.detect(r.user.id, id, r.user.id);
  }
}
@Controller('admin/services/:id/software')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceSoftwareController {
  constructor(
    private readonly views: SoftwareViewService,
    private readonly plans: SoftwarePlanService,
    private readonly operations: SoftwareOperationsService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:read:any')
  async get(@Req() r: Actor, @Param('id') id: string) {
    const view = await this.views.get(id, undefined, r.user.id);
    return {
      ...view,
      canManage:
        view.canManage &&
        !!r.user.permissions?.includes('service:software:manage:any'),
      canReset:
        view.canReset &&
        !!r.user.permissions?.includes('service:software:reset:any'),
    };
  }
  @Post('preview') @Permissions('service:software:manage:any') preview(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: PreviewSoftwareChange,
  ) {
    return this.plans.preview(r.user.id, id, input);
  }
  @Post('apply') @Permissions('service:software:manage:any') apply(
    @Req() r: Actor,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.operations.apply(r.user.id, id, input, undefined, false);
  }
  @Post('reset')
  @Permissions('service:software:manage:any', 'service:software:reset:any')
  reset(@Req() r: Actor, @Param('id') id: string, @Body() input: unknown) {
    return this.operations.apply(r.user.id, id, input, undefined, true);
  }
  @Post('detect') @Permissions('service:software:manage:any') detect(
    @Req() r: Actor,
    @Param('id') id: string,
  ) {
    return this.operations.detect(r.user.id, id);
  }
}
