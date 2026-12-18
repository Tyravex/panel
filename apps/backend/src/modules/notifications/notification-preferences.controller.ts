import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import {
  NotificationPreferencesService,
  notificationPreferenceInput,
} from './notification-preferences.service';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
@Controller('notifications/preferences')
@UseGuards(JwtAuthGuard)
export class NotificationPreferencesController {
  constructor(private readonly preferences: NotificationPreferencesService) {}
  @Get('administrative') administrative(
    @Req() req: { user: { id: number; permissions?: string[] } },
  ) {
    return this.preferences.administrative(
      req.user.id,
      req.user.permissions ?? [],
    );
  }
  @Patch('administrative')
  @UseGuards(CookieMutationOriginGuard)
  saveAdministrative(
    @Req() req: { user: { id: number; permissions?: string[] } },
    @Body() input: unknown,
  ) {
    return this.preferences.administrative(
      req.user.id,
      req.user.permissions ?? [],
      input,
    );
  }
  @Get() get(@Req() req: { user: { id: number } }) {
    return this.preferences.get(req.user.id);
  }
  @Patch() @UseGuards(CookieMutationOriginGuard) save(
    @Req() req: { user: { id: number } },
    @Body() input: unknown,
  ) {
    const patch = notificationPreferenceInput(input);
    return this.preferences.save(
      req.user.id,
      Object.keys(patch).length === 1 && patch.showSuccess !== undefined
        ? patch.showSuccess
        : patch,
    );
  }
}

@Controller('services/:serviceId/notification-preferences')
@UseGuards(JwtAuthGuard)
export class ServiceNotificationPreferencesController {
  constructor(private readonly preferences: NotificationPreferencesService) {}
  @Get() get(
    @Req() req: { user: { id: number } },
    @Param('serviceId') serviceId: string,
  ) {
    return this.preferences.getForService(req.user.id, serviceId);
  }
  @Patch() @UseGuards(CookieMutationOriginGuard) save(
    @Req() req: { user: { id: number } },
    @Param('serviceId') serviceId: string,
    @Body() input: unknown,
  ) {
    return this.preferences.saveForService(
      req.user.id,
      serviceId,
      notificationPreferenceInput(input, true),
    );
  }
}
