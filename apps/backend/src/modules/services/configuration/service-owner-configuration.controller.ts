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
import { OwnerServiceConfigurationDto } from '../dto/owner-service-configuration.dto';
import { ServiceOwnerConfigurationService } from './service-owner-configuration.service';

@Controller('services/:id/configuration')
@UseGuards(JwtAuthGuard)
export class ServiceOwnerConfigurationController {
  constructor(
    private readonly configuration: ServiceOwnerConfigurationService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    return this.configuration.get(request.user.id, id);
  }
  @Get('software')
  @Header('Cache-Control', 'no-store')
  software(@Param('id') id: string, @Req() request: { user: { id: number } }) {
    return this.configuration.software(request.user.id, id);
  }
  @Patch()
  @Header('Cache-Control', 'no-store')
  update(
    @Param('id') id: string,
    @Req() request: { user: { id: number } },
    @Body() input: OwnerServiceConfigurationDto,
  ) {
    return this.configuration.update(request.user.id, id, input);
  }
}
