import { Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { EggServiceUpdateService } from './egg-service-update.service';

@Controller('admin/eggs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EggServiceUpdateController {
  constructor(private readonly updates: EggServiceUpdateService) {}
  @Post(':id/apply-to-services')
  @Permissions('egg:manage', 'service:manage:any')
  apply(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    return this.updates.apply(request.user.id, id);
  }
}
