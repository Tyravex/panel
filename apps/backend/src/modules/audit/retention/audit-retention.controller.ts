import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { AuditRetentionService } from './audit-retention.service';

@Controller('admin/audit/retention')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AuditRetentionController {
  constructor(private readonly retention: AuditRetentionService) {}
  @Get()
  @Permissions('audit:read', 'settings:read')
  read() {
    return this.retention.read();
  }
  @Patch()
  @Permissions('audit:read', 'settings:manage')
  save(@Body() body: unknown, @Req() request: { user: { id: number } }) {
    return this.retention.save(body, request.user.id);
  }
}
