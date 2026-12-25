import { Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceOperationRecoveryService } from './service-operation-recovery.service';

@Controller('services/:serviceId/jobs/reconcile')
@UseGuards(JwtAuthGuard)
export class ServiceOperationRecoveryController {
  constructor(private readonly recovery: ServiceOperationRecoveryService) {}
  @Post()
  reconcile(
    @Req() req: { user: { id: number } },
    @Param('serviceId') serviceId: string,
  ) {
    return this.recovery.reconcile(req.user.id, serviceId);
  }
}
