import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
  Optional,
} from '@nestjs/common';
import { IsString, Length, IsOptional, IsIn } from 'class-validator';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { SystemTaskRepository } from '../operations/system-task.repository';
import {
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  type SystemAlertTestInput,
} from '@shared/types';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { NotificationPreferencesService } from '@/modules/notifications/notification-preferences.service';

export class SystemAlertTestDto implements SystemAlertTestInput {
  @IsString() @Length(1, 128) confirmationPassword!: string;
  @IsOptional()
  @IsIn(NOTIFICATION_SEVERITIES)
  severity?: SystemAlertTestInput['severity'];
  @IsOptional()
  @IsIn(NOTIFICATION_CHANNELS)
  channel?: SystemAlertTestInput['channel'];
  @IsOptional()
  @IsIn(NOTIFICATION_CATEGORIES)
  category?: SystemAlertTestInput['category'];
}
@Controller('admin/system/alerts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SystemAlertsController {
  constructor(
    private readonly tasks: SystemTaskRepository,
    private readonly sensitive: SensitiveActionsService,
    @Optional() private readonly preferences?: NotificationPreferencesService,
  ) {}
  @Post('test')
  @UseGuards(CookieMutationOriginGuard)
  @Permissions('system:manage', 'system:read')
  async test(
    @Req() request: { user: { id: number; username: string } },
    @Body() input: SystemAlertTestDto,
  ) {
    // Existing password protection is rate limited; queue deduplication also bounds successful tests per account.
    await this.sensitive.verifyPassword(
      request.user.id,
      input.confirmationPassword,
    );
    if (input.channel === 'email' || input.channel === 'discord') {
      const prefs = await this.preferences?.get(request.user.id, 'ADMIN');
      if (
        !prefs ||
        (input.channel === 'email'
          ? !prefs.capabilities.emailReady
          : !prefs.capabilities.discordReady)
      )
        throw new BadRequestException('ALERT_TEST_CHANNEL_UNAVAILABLE');
    }
    return this.tasks.enqueue(
      'SYSTEM_ALERT',
      {
        event: 'SYSTEM_ALERT_TEST',
        test: true,
        ...(input.severity ? { severity: input.severity } : {}),
        ...(input.channel ? { channel: input.channel } : {}),
        ...(input.category ? { category: input.category } : {}),
      },
      {
        actor: request.user,
        dedupeKey: `system-alert-test:${request.user.id}:${Math.floor(Date.now() / 60000)}`,
      },
    );
  }
}
