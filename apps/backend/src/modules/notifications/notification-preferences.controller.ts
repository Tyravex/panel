import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { NotificationPreferencesService } from './notification-preferences.service';
class PreferencesDto { @IsBoolean() showSuccess!: boolean; }
@Controller('notifications/preferences')
@UseGuards(JwtAuthGuard)
export class NotificationPreferencesController {
  constructor(private readonly preferences: NotificationPreferencesService) {}
  @Get() get(@Req() req: { user: { id: number } }) { return this.preferences.get(req.user.id); }
  @Patch() save(@Req() req: { user: { id: number } }, @Body() dto: PreferencesDto) { return this.preferences.save(req.user.id, dto.showSuccess); }
}
