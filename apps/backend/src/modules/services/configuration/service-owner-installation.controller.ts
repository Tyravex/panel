import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServicesService } from '../services.service';
import { ServiceCompatibilityService } from './service-compatibility.service';

@Controller('services/:id/installation-readiness')
@UseGuards(JwtAuthGuard)
export class ServiceOwnerInstallationController {
  constructor(private readonly services: ServicesService, private readonly compatibility: ServiceCompatibilityService) {}
  @Get()
  async get(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    // Resolve ownership before reading configuration or Agent capabilities.
    await this.services.getUserService(id, request.user.id);
    const result = await this.compatibility.get(id);
    return { ready: result.ready, blockers: result.blockers, missingVariables: result.missingVariables, canKill: result.canKill, startReady: result.startReady, startBlockers: result.startBlockers };
  }
}
