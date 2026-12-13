import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { PanelResetService, resetProgress } from './panel-reset.service';
import { signalPanelReset } from './reset-lifecycle';

@Controller('admin/system/reset')
@UseGuards(JwtAuthGuard)
export class PanelResetController {
  constructor(private readonly reset: PanelResetService) {}
  @Post('preview')
  @Header('Cache-Control', 'no-store')
  preview(@Req() req: { user: { id: number } }, @Body() body: unknown) {
    return this.reset.preview(req.user.id, body);
  }
  @Post(':id/execute')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  async execute(
    @Req() req: { user: { id: number } },
    @Param('id') id: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const receipt = await this.reset.execute(req.user.id, id, body);
    const finish = () => signalPanelReset(id);
    res.once('finish', finish);
    // A disconnected client must not replay an already accepted operation.
    res.once('close', finish);
    return receipt;
  }
}

@Controller('setup/reset')
export class PanelResetProgressController {
  constructor(private readonly db: PrismaService) {}
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  progress(
    @Param('id') id: string,
    @Req() req: { headers: Record<string, unknown> },
  ) {
    return resetProgress(this.db, id, req.headers['x-tyravex-reset-receipt']);
  }
}
