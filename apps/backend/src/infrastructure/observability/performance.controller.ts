import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { PerformanceMetricsService } from './performance-metrics.service';

@Controller('admin/performance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('settings:read')
export class PerformanceController {
  constructor(
    private readonly metrics: PerformanceMetricsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  snapshot() {
    const { rss, heapUsed, heapTotal, external } = process.memoryUsage();
    return {
      measuredAt: new Date().toISOString(),
      scope: 'current_backend_process_since_startup',
      http: this.metrics.snapshot(),
      database: this.prisma.getPerformanceSnapshot(),
      process: {
        uptimeSeconds: process.uptime(),
        memoryBytes: { rss, heapUsed, heapTotal, external },
        cpuMicroseconds: process.cpuUsage(),
      },
    };
  }
}
