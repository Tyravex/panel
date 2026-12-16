import {
  Controller,
  ForbiddenException,
  Get,
  Module,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import type { OverviewData } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('admin/overview')
@UseGuards(JwtAuthGuard)
export class AdminOverviewController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() async overview(
    @Req() req: { user: { permissions?: string[] } },
  ): Promise<OverviewData<Date>> {
    const can = (key: string) => req.user.permissions?.includes(key) === true;
    if (
      ![
        'service:read:any',
        'service:create',
        'service:manage:any',
        'service:transfer:any',
        'service:install:any',
        'user:read',
        'user:manage',
        'user:create',
        'node:read',
        'node:manage',
        'egg:read',
        'egg:import',
        'egg:manage',
        'egg-repository:manage',
        'egg-repository:sync',
        'plugin:read',
        'plugin:manage',
        'settings:read',
        'settings:manage',
        'region:manage',
        'location:manage',
        'role:read',
        'role:manage',
        'role:assign',
        'audit:read',
      ].some(can)
    )
      throw new ForbiddenException();
    const [services, users, nodes, eggs, plugins, jobs] = await Promise.all([
      can('service:read:any')
        ? this.prisma.service.groupBy({ by: ['installStatus'], _count: true })
        : null,
      can('user:read') ? this.prisma.user.count() : null,
      can('node:read')
        ? this.prisma.node.findMany({
            select: {
              id: true,
              name: true,
              status: true,
              lastSeenAt: true,
              _count: { select: { services: true } },
            },
            orderBy: { name: 'asc' },
          })
        : null,
      can('egg:read')
        ? this.prisma.egg.groupBy({
            by: ['isEnabled'],
            _count: true,
          })
        : null,
      can('plugin:read')
        ? this.prisma.plugin.groupBy({ by: ['status'], _count: true })
        : null,
      can('service:read:any')
        ? this.prisma.job.count({
            where: {
              serviceId: { not: null },
              status: { in: ['PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING'] },
            },
          })
        : null,
    ]);
    return {
      measuredAt: new Date().toISOString(),
      services,
      users,
      nodes,
      eggs,
      plugins,
      activeJobs: jobs,
    };
  }
}
@Module({ imports: [PrismaModule], controllers: [AdminOverviewController] })
export class AdminOverviewModule {}
