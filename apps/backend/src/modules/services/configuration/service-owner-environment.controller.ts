import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceEnvironmentService } from './service-environment.service';

@Controller('services/:id/environment')
@UseGuards(JwtAuthGuard)
export class ServiceOwnerEnvironmentController {
  constructor(private readonly environment: ServiceEnvironmentService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  metadata(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    return this.environment.ownedMetadata(request.user.id, id);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  update(
    @Param('id') id: string,
    @Req() request: { user: { id: number } },
    @Body() changes: unknown,
  ) {
    return this.environment.updateOwned(request.user.id, id, changes);
  }
}
