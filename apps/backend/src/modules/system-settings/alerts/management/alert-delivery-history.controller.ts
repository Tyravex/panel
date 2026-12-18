import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { AlertDeliveryHistoryService } from './alert-delivery-history.service';
import type { AlertActor } from './alert-management.service';
@Controller('admin/system/alerts/management/deliveries')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AlertDeliveryHistoryController {
  constructor(
    private readonly history: AlertDeliveryHistoryService,
    private readonly sensitive: SensitiveActionsService,
  ) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('system:read', 'mail:read')
  list(
    @Req() req: { user: AlertActor },
    @Query() query: Record<string, unknown>,
  ) {
    return this.history.list(req.user, query);
  }
  @Post(':id/retry')
  @Permissions('system:manage', 'mail:manage')
  @UseGuards(CookieMutationOriginGuard)
  async retry(
    @Req() req: { user: AlertActor },
    @Param('id') id: string,
    @Body() input: { confirmationPassword?: unknown },
  ) {
    if (
      !input ||
      Object.keys(input).some((key) => key !== 'confirmationPassword')
    )
      throw new BadRequestException('INVALID_DELIVERY_RETRY');
    await this.sensitive.verifyPassword(
      req.user.id,
      input.confirmationPassword,
    );
    return this.history.retry(req.user, id);
  }
}
