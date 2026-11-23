import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { HttpPerformanceMiddleware } from './http-performance.middleware';
import { PerformanceController } from './performance.controller';
import { PerformanceMetricsService } from './performance-metrics.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [PerformanceController],
  providers: [PerformanceMetricsService, HttpPerformanceMiddleware],
  exports: [PerformanceMetricsService, HttpPerformanceMiddleware],
})
export class ObservabilityModule {}
