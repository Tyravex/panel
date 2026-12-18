import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { BrandingStorageService } from './branding-storage.service';

@Controller('admin/branding/storage')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BrandingStorageController {
  constructor(private readonly storage: BrandingStorageService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('settings:read')
  overview() {
    return this.storage.overview();
  }

  @Post('cleanup')
  @HttpCode(200)
  @UseGuards(CookieMutationOriginGuard)
  @Permissions('settings:manage')
  cleanup(@Req() request: { user: { id: number } }, @Body() body: unknown) {
    if (
      body !== undefined &&
      (!body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length > 0)
    ) {
      throw new BadRequestException('INVALID_BRANDING_STORAGE_CLEANUP');
    }
    return this.storage.cleanup(request.user.id);
  }
}
