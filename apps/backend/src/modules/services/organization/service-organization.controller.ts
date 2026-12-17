import {
  Body,
  Controller,
  Get,
  Header,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceOrganizationService } from './service-organization.service';
import { SaveServiceOrganizationDto } from './service-organization.dto';

@Controller('user/service-organization')
@UseGuards(JwtAuthGuard)
export class ServiceOrganizationController {
  constructor(private readonly service: ServiceOrganizationService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  get(@Req() req: { user: { id: number } }) {
    return this.service.get(req.user.id);
  }
  @Put()
  @Header('Cache-Control', 'no-store')
  save(
    @Req() req: { user: { id: number } },
    @Body() input: SaveServiceOrganizationDto,
  ) {
    return this.service.save(req.user.id, input);
  }
}
