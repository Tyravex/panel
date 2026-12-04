import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JobType } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { ServiceJobsService } from './service-jobs.service';
import { ServiceInstallCancellationService } from './service-install-cancellation.service';
import { publicServiceJob } from './job-public-projection';

@Controller('admin/services/:id/jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceJobsController {
  constructor(
    private readonly jobs: ServiceJobsService,
    private readonly cancellation: ServiceInstallCancellationService,
  ) {}
  @Get() @Permissions('service:read:any') history(@Param('id') id: string) {
    return this.jobs.getHistory(id);
  }
  @Get('active') @Permissions('service:read:any') active(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return this.jobs.getActive(req.user.id, id, true);
  }
  @Post('install') @Permissions('service:install:any') async install(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return publicServiceJob(
      await this.jobs.create(req.user.id, id, JobType.INSTALL, true),
    );
  }
  @Post(':jobId/cancel') @Permissions('service:install:any') cancel(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Param('jobId') jobId: string,
  ) {
    return this.cancellation.cancel(req.user.id, id, jobId);
  }
  @Post('start') @Permissions('service:manage:any') async start(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return publicServiceJob(
      await this.jobs.createLifecycle(req.user.id, id, 'START'),
    );
  }
  @Post('stop') @Permissions('service:manage:any') async stop(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return publicServiceJob(
      await this.jobs.createLifecycle(req.user.id, id, 'STOP'),
    );
  }
  @Post('kill') @Permissions('service:manage:any') async kill(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return publicServiceJob(
      await this.jobs.createLifecycle(req.user.id, id, 'KILL'),
    );
  }
  @Post('restart') @Permissions('service:manage:any') async restart(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return publicServiceJob(
      await this.jobs.createLifecycle(req.user.id, id, 'RESTART'),
    );
  }
}
