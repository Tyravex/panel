import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServicePresentationService } from './service-presentation.service';
type Actor = { user: { id: number } };

@Controller('services/:id/presentation')
@UseGuards(JwtAuthGuard)
export class ServicePresentationController {
  constructor(private readonly presentation: ServicePresentationService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  read(@Req() req: Actor, @Param('id') id: string) {
    return this.presentation.read(req.user.id, id);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  update(@Req() req: Actor, @Param('id') id: string, @Body() input: unknown) {
    return this.presentation.update(req.user.id, id, input);
  }
}
@Controller('admin/services/:id/presentation')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServicePresentationController {
  constructor(private readonly presentation: ServicePresentationService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:read:any')
  read(@Req() req: Actor, @Param('id') id: string) {
    return this.presentation.read(req.user.id, id, true);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:manage:any')
  update(@Req() req: Actor, @Param('id') id: string, @Body() input: unknown) {
    return this.presentation.update(req.user.id, id, input, true);
  }
}
