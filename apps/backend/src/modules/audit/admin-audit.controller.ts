import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import type { AuditFilters } from '@shared/types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { AdminAuditService } from './admin-audit.service';

@Controller('admin/audit')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('audit:read')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}
  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="tyravex-audit.csv"')
  @Header('Cache-Control', 'no-store')
  export(@Query() filters: AuditFilters) {
    return this.audit.export(filters);
  }
  @Get()
  list(@Query() filters: AuditFilters) {
    return this.audit.list(filters);
  }
}
