import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ServiceAccessSummary } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServicesService } from '../services.service';
import { ServiceCompatibilityService } from './service-compatibility.service';
import { projectOwnerReadiness } from './owner-readiness-projection';

function authorizeReadiness(access: ServiceAccessSummary) {
  if (
    !access.permissions.some((key) =>
      [
        'service:power:start',
        'service:power:restart',
        'service:software:view',
      ].includes(key),
    )
  )
    throw new ForbiddenException('SERVICE_PERMISSION_REQUIRED');
}

@Controller('services/:id/installation-readiness')
@UseGuards(JwtAuthGuard)
export class ServiceOwnerInstallationController {
  constructor(
    private readonly services: ServicesService,
    private readonly compatibility: ServiceCompatibilityService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    // Resolve ownership before reading configuration or Agent capabilities.
    const before = await this.services.getUserService(id, request.user.id);
    authorizeReadiness(before.access);
    const result = await this.compatibility.get(id);
    const after = await this.services.getUserService(id, request.user.id);
    authorizeReadiness(after.access);
    return projectOwnerReadiness(result, {
      ...after.access,
      permissions: after.access.permissions.filter((permission) =>
        before.access.permissions.includes(permission),
      ),
    });
  }
}
