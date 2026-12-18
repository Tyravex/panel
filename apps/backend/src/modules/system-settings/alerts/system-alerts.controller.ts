import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { SystemTaskRepository } from '../operations/system-task.repository';
import type { SystemAlertTestInput } from '@shared/types';

export class SystemAlertTestDto implements SystemAlertTestInput {
  @IsString() @Length(1, 128) confirmationPassword!: string;
}
@Controller('admin/system/alerts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SystemAlertsController {
  constructor(
    private readonly tasks: SystemTaskRepository,
    private readonly sensitive: SensitiveActionsService,
  ) {}
  @Post('test')
  @Permissions('system:manage')
  async test(
    @Req() request: { user: { id: number; username: string } },
    @Body() input: SystemAlertTestDto,
  ) {
    // Existing password protection is rate limited; queue deduplication also bounds successful tests per account.
    await this.sensitive.verifyPassword(
      request.user.id,
      input.confirmationPassword,
    );
    return this.tasks.enqueue(
      'SYSTEM_ALERT',
      { event: 'SYSTEM_ALERT_TEST', test: true },
      {
        actor: request.user,
        dedupeKey: `system-alert-test:${request.user.id}:${Math.floor(Date.now() / 60000)}`,
      },
    );
  }
}
