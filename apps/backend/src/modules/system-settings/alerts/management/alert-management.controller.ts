import {
  Body,
  Controller,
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
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import {
  AlertManagementService,
  type AlertActor,
} from './alert-management.service';
@Controller('admin/system/alerts/management')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AlertManagementController {
  constructor(private readonly management: AlertManagementService) {}
  @Get() @Header('Cache-Control', 'no-store') @Permissions('system:read') state(
    @Req() req: { user: AlertActor },
  ) {
    return this.management.state(req.user);
  }
  @Get('directory')
  @Header('Cache-Control', 'no-store')
  @Permissions('system:read')
  directory(@Req() req: { user: AlertActor }) {
    return this.management.directory(req.user);
  }
  @Post('simulate')
  @Permissions('system:manage', 'system:read')
  @UseGuards(CookieMutationOriginGuard)
  simulate(@Req() req: { user: AlertActor }, @Body() input: unknown) {
    return this.management.simulate(req.user, input);
  }
  @Patch('incidents/:id/acknowledgement')
  @Permissions('system:manage', 'system:read')
  @UseGuards(CookieMutationOriginGuard)
  acknowledge(
    @Req() req: { user: AlertActor },
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.management.acknowledge(req.user, id, input);
  }
}
