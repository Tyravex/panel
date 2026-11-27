import { Body, Controller, Header, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceCardMetricsService } from './service-card-metrics.service';

@Controller('services/dashboard')
@UseGuards(JwtAuthGuard)
export class ServiceDashboardController {
  constructor(private readonly metrics: ServiceCardMetricsService) {}
  @Post('metrics')
  @Header('Cache-Control', 'no-store')
  read(@Req() request: { user: { id: number } }, @Body() body: unknown) {
    return this.metrics.read(request.user.id, body);
  }
}
