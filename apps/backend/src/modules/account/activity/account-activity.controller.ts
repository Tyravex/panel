import { Controller, Get, Header, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { AccountActivityService } from './account-activity.service';
@Controller('user/security/activity')
@UseGuards(JwtAuthGuard)
export class AccountActivityController {
  constructor(private readonly activity: AccountActivityService) {}
  @Get() @Header('Cache-Control', 'no-store') list(
    @Req() request: { user: { id: number } },
    @Query() query: Record<string, unknown>,
  ) {
    return this.activity.list(request.user.id, query);
  }
}
