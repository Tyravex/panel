import {
  Body,
  Controller,
  Get,
  Header,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SetupOnboardingOwnerGuard } from './setup-onboarding-owner.guard';
import { SetupOnboardingService } from './setup-onboarding.service';

@Controller('admin/setup/onboarding')
@UseGuards(JwtAuthGuard, SetupOnboardingOwnerGuard)
export class SetupOnboardingController {
  constructor(private readonly onboarding: SetupOnboardingService) {}
  @Get() @Header('Cache-Control', 'no-store') status() {
    return this.onboarding.status();
  }
  @Get('catalog') @Header('Cache-Control', 'no-store') catalog() {
    return this.onboarding.getCatalog();
  }
  @Patch('preferences') @Header('Cache-Control', 'no-store') preferences(
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
  ) {
    return this.onboarding.preferences(req.user.id, body);
  }
  @Post('item') @Header('Cache-Control', 'no-store') item(
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
  ) {
    return this.onboarding.item(req.user.id, body);
  }
  @Post('complete') @Header('Cache-Control', 'no-store') complete(
    @Req() req: { user: { id: number } },
    @Body() body: unknown,
  ) {
    return this.onboarding.complete(req.user.id, body);
  }
}
