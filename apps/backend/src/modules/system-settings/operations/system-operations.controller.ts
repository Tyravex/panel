import { Controller, Get, Header, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SystemOperationHistoryService } from './system-operation-history.service';
import { SystemOperationHistoryDto } from './system-operation-history.dto';

@Controller('admin/system/operations')
@UseGuards(JwtAuthGuard)
export class SystemOperationsController {
  constructor(private readonly history: SystemOperationHistoryService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @Req() request: { user: { permissions?: string[] } },
    @Query() query: SystemOperationHistoryDto,
  ) {
    // Access is checked per task kind; a generic system permission must not expose mail or backups.
    return this.history.list(request.user.permissions ?? [], query);
  }
}
