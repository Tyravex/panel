import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ArtworkService } from './artwork.service';
interface ArtworkRequest {
  user: { id: number; permissions?: string[] };
  body: Buffer;
  headers: Record<string, string | undefined>;
}
function permission(req: ArtworkRequest, key: string) {
  if (!req.user.permissions?.includes(key)) throw new ForbiddenException();
}
@Controller()
@UseGuards(JwtAuthGuard)
export class ArtworkController {
  constructor(private readonly artwork: ArtworkService) {}
  @Get('artwork/services') @Header('Cache-Control', 'no-store') services(
    @Req() req: ArtworkRequest,
  ) {
    return this.artwork.forUser(req.user.id);
  }
  @Get('admin/artwork') library(@Req() req: ArtworkRequest) {
    permission(req, 'settings:read');
    return this.artwork.library();
  }
  @Post('admin/artwork/assets') upload(@Req() req: ArtworkRequest) {
    permission(req, 'settings:manage');
    let name: string;
    try {
      name = decodeURIComponent(req.headers['x-artwork-name'] ?? '');
    } catch {
      throw new BadRequestException('INVALID_ARTWORK_NAME');
    }
    return this.artwork.upload(name, req.body);
  }
  @Post('admin/artwork/choices') create(
    @Req() req: ArtworkRequest,
    @Body() body: unknown,
  ) {
    permission(req, 'settings:manage');
    return this.artwork.save(null, body, req.user.id);
  }
  @Delete('admin/artwork/assets/:id') removeAsset(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
  ) {
    permission(req, 'settings:manage');
    return this.artwork.removeAsset(id, req.user.id);
  }
  @Patch('admin/artwork/choices/:id') update(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    permission(req, 'settings:manage');
    return this.artwork.save(id, body, req.user.id);
  }
  @Delete('admin/artwork/choices/:id') removeChoice(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
  ) {
    permission(req, 'settings:manage');
    return this.artwork.removeChoice(id, req.user.id);
  }
  @Get('artwork/assets/:id')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  async image(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    res
      .type('image/webp')
      .send(
        await this.artwork.image(
          id,
          req.user.id,
          !!req.user.permissions?.includes('settings:read'),
          !!req.user.permissions?.includes('egg:read'),
        ),
      );
  }
  @Get('services/:id/artwork') @Header('Cache-Control', 'no-store') get(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
  ) {
    return this.artwork.forService(id, req.user.id);
  }
  @Get('admin/services/:id/artwork') adminServiceArtwork(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
  ) {
    permission(req, 'service:manage:any');
    return this.artwork.forService(id, req.user.id, true);
  }
  @Get('admin/services/:id/artwork/assets/:assetId')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  async adminServiceImage(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
    @Param('assetId') assetId: string,
    @Res() res: Response,
  ) {
    permission(req, 'service:manage:any');
    res
      .type('image/webp')
      .send(await this.artwork.adminImageForService(id, assetId, req.user.id));
  }
  @Patch('services/:id/artwork') select(
    @Req() req: ArtworkRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.artwork.select(id, req.user.id, body);
  }
}
