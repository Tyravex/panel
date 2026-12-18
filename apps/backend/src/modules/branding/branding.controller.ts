import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { BrandingService } from './branding.service';
import { BrandingAssetStore } from './assets/branding-asset.store';
import { brandingKind } from './branding.input';

@Controller('branding')
export class BrandingController {
  constructor(
    private readonly branding: BrandingService,
    private readonly assets: BrandingAssetStore,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  settings() {
    return this.branding.publicSettings();
  }

  @Get('assets/:kind/:hash')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async image(
    @Param('kind') value: string,
    @Param('hash') hash: string,
    @Query('size') size: unknown,
    @Res() response: Response,
  ) {
    const kind = brandingKind(value);
    if (size !== undefined && !['32', '180', '512'].includes(size as string))
      throw new BadRequestException('INVALID_BRANDING_ASSET');
    const data = await this.assets.image(
      kind,
      hash,
      size === undefined ? 512 : (Number(size) as 32 | 180 | 512),
    );
    response.type(kind === 'icon' ? 'image/png' : 'image/webp').send(data);
  }
}

@Controller('admin/branding')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminBrandingController {
  constructor(
    private readonly branding: BrandingService,
    private readonly assets: BrandingAssetStore,
  ) {}

  @Get()
  @Permissions('settings:read')
  @Header('Cache-Control', 'no-store')
  settings() {
    return this.branding.adminSettings();
  }

  @Patch()
  @Permissions('settings:manage')
  @UseGuards(CookieMutationOriginGuard)
  update(@Body() body: unknown, @Req() request: { user: { id: number } }) {
    return this.branding.update(body, request.user.id);
  }

  @Post('assets/:kind')
  @Permissions('settings:manage')
  @UseGuards(CookieMutationOriginGuard)
  upload(@Param('kind') kind: string, @Req() request: { body: unknown }) {
    return this.assets.upload(brandingKind(kind), request.body);
  }
}
