import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { EggArtworkImportService } from './egg-artwork-import.service';
interface EggArtworkRequest {
  user: { id: number; permissions?: string[] };
}
@Controller('admin/eggs/:id/artwork')
@UseGuards(JwtAuthGuard)
export class EggArtworkController {
  constructor(private readonly artwork: EggArtworkImportService) {}
  @Get() get(@Param('id') id: string, @Req() req: EggArtworkRequest) {
    if (
      !req.user.permissions?.includes('egg:read') &&
      !req.user.permissions?.includes('settings:read')
    )
      throw new ForbiddenException();
    return this.artwork.summary(id);
  }
  @Post() import(@Param('id') id: string, @Req() req: EggArtworkRequest) {
    if (
      !req.user.permissions?.includes('egg:manage') &&
      !req.user.permissions?.includes('settings:manage')
    )
      throw new ForbiddenException();
    return this.artwork.import(id, req.user.id);
  }
}
