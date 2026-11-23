import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceAppearanceService } from './service-appearance.service';

@Controller('user/service-appearance')
@UseGuards(JwtAuthGuard)
export class ServiceAppearanceController {
  constructor(private readonly appearance: ServiceAppearanceService) {}
  @Get() @Header('Cache-Control', 'no-store') get(
    @Req() req: { user: { id: number } },
  ) {
    return this.appearance.get(req.user.id);
  }
  @Patch() @Header('Cache-Control', 'no-store') save(
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
  ) {
    return this.appearance.save(req.user.id, body);
  }
}
