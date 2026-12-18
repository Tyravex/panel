import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { BrandingHistoryService } from './branding-history.service';

@Controller('admin/branding/history')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BrandingHistoryController {
  constructor(private readonly history: BrandingHistoryService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('settings:read')
  list(@Query() query: Record<string, unknown>) {
    return this.history.list(query);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Permissions('settings:manage')
  @UseGuards(CookieMutationOriginGuard)
  restore(
    @Param('id') id: string,
    @Body() input: unknown,
    @Req() request: { user: { id: number } },
  ) {
    return this.history.restore(id, input, request.user.id);
  }
}
