import {
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { HttpRequestContext } from '@/infrastructure/observability/http-request-context';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceCardMetricsService } from './service-card-metrics.service';

@Controller('services/dashboard')
@UseGuards(JwtAuthGuard)
export class ServiceDashboardController {
  constructor(private readonly metrics: ServiceCardMetricsService) {}
  @Post('metrics')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  read(
    @Req() request: { user: { id: number } } & HttpRequestContext,
    @Body() body: unknown,
  ) {
    return this.metrics.read(
      request.user.id,
      body,
      request.performanceRequestId,
    );
  }
}
