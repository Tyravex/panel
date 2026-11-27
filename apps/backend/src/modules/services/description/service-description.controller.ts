import {
  Body,
  Controller,
  Header,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ServiceDescriptionInput } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceDescriptionService } from './service-description.service';
type Actor = { user: { id: number } };

@Controller('services/:id/description')
@UseGuards(JwtAuthGuard)
export class ServiceDescriptionController {
  constructor(private readonly descriptions: ServiceDescriptionService) {}
  @Patch()
  @Header('Cache-Control', 'no-store')
  update(
    @Req() request: Actor,
    @Param('id') id: string,
    @Body() input: ServiceDescriptionInput,
  ) {
    return this.descriptions.update(request.user.id, id, input);
  }
}

@Controller('admin/services/:id/description')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceDescriptionController {
  constructor(private readonly descriptions: ServiceDescriptionService) {}
  @Patch()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:manage:any')
  update(
    @Req() request: Actor,
    @Param('id') id: string,
    @Body() input: ServiceDescriptionInput,
  ) {
    return this.descriptions.update(request.user.id, id, input, true);
  }
}
