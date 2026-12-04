import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { SoftwareVersionsService } from './software-versions.service';
@Controller('services/:id/software/versions')
@UseGuards(JwtAuthGuard)
export class ServiceSoftwareVersionsController {
  constructor(private readonly versions: SoftwareVersionsService) {}
  @Get() @Header('Cache-Control', 'no-store') get(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Query('engine') engine: string,
  ) {
    return this.versions.list(id, engine, undefined, req.user.id);
  }
}
@Controller('admin/services/:id/software/versions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminSoftwareVersionsController {
  constructor(private readonly versions: SoftwareVersionsService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('service:read:any')
  get(@Param('id') id: string, @Query('engine') engine: string) {
    return this.versions.list(id, engine, undefined);
  }
}
