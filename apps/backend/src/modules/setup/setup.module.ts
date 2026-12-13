import {
  Body,
  Controller,
  Get,
  Header,
  Module,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { PrismaModule } from '@/prisma/prisma.module';
import { SetupService } from './setup.service';
import { SetupGuard } from './setup.guard';
import { SetupChecksService } from './setup-checks.service';
import { PanelResetProgressController } from '../system-settings/reset/panel-reset.controller';

@Controller('setup')
class SetupController {
  constructor(
    private readonly setup: SetupService,
    private readonly checks: SetupChecksService,
  ) {}
  @Get('status') @Header('Cache-Control', 'no-store') status() {
    return this.setup.status();
  }
  @Get('checks') @UseGuards(SetupGuard) check() {
    return this.checks.check();
  }
  @Post('complete')
  @UseGuards(SetupGuard)
  async complete(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.setup.complete(body);
    if (res.destroyed) this.setup.signalFinished();
    res.once('finish', () => this.setup.signalFinished());
    res.once('close', () => this.setup.signalFinished());
    return result;
  }
}

@Module({
  imports: [PrismaModule],
  controllers: [SetupController, PanelResetProgressController],
  providers: [SetupService, SetupGuard, SetupChecksService],
})
export class SetupModule {}
