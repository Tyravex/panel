import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { IsEnum, IsIn } from 'class-validator';
import type { ServiceLifecycleAction } from './service-lifecycle-job';
import { JobType } from '@prisma/client';
import { Request as ExpressRequest } from 'express';
import { UserDTO } from '@shared/types';

import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceJobsService } from './service-jobs.service';
import { publicServiceJob } from './job-public-projection';

class CreateServiceJobDto {
  @IsEnum(JobType)
  type!: JobType;
}

class ServicePowerDto {
  @IsIn(['START', 'STOP', 'RESTART', 'KILL'])
  action!: ServiceLifecycleAction;
}

type AuthenticatedRequest = ExpressRequest & {
  user: UserDTO;
};

@Controller('services/:serviceId/jobs')
@UseGuards(JwtAuthGuard)
export class ServiceJobsController {
  constructor(private readonly serviceJobsService: ServiceJobsService) {}

  @Get('history')
  history(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId') serviceId: string,
  ) {
    return this.serviceJobsService.getOwnerHistory(req.user.id, serviceId);
  }

  @Post('power')
  async power(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId') serviceId: string,
    @Body() dto: ServicePowerDto,
  ) {
    return publicServiceJob(
      await this.serviceJobsService.createOwnerLifecycle(
        req.user.id,
        serviceId,
        dto.action,
      ),
    );
  }

  @Get('active')
  getActive(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId') serviceId: string,
  ) {
    return this.serviceJobsService.getActive(req.user.id, serviceId);
  }

  @Post()
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId') serviceId: string,
    @Body() dto: CreateServiceJobDto,
  ) {
    return publicServiceJob(
      await this.serviceJobsService.create(req.user.id, serviceId, dto.type),
    );
  }
}
