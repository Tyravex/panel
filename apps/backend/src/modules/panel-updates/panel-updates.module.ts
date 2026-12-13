import {
  Controller,
  Get,
  Post,
  Module,
  UseGuards,
  Header,
  Query,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PanelReleasesService } from './panel-releases.service';
import { PanelUpdateHistoryService } from './panel-update-history.service';
import { ConfigurationCoreModule } from '../system-settings/configuration-core.module';
import { AuthModule } from '../auth/auth.module';
import { PanelInstallationRepository } from './execution/installation.repository';
import { PanelInstallationController } from './execution/installation.controller';
import { PanelInstallationWorker } from './execution/installation.worker';
@Controller('admin/panel-updates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('settings:read')
export class PanelUpdatesController {
  constructor(
    private readonly releases: PanelReleasesService,
    private readonly historyService: PanelUpdateHistoryService,
  ) {}
  @Get('history') @Header('Cache-Control', 'no-store') history(
    @Query('page') page?: string,
  ) {
    return this.historyService.list(Number(page ?? 1));
  }
  @Get() @Header('Cache-Control', 'no-store') get() {
    return this.releases.get();
  }
  @Post('check') @Permissions('settings:manage') check() {
    return this.releases.get(true);
  }
}
@Module({
  imports: [ConfigurationCoreModule, AuthModule],
  controllers: [PanelUpdatesController, PanelInstallationController],
  providers: [
    PanelReleasesService,
    PanelUpdateHistoryService,
    PanelInstallationRepository,
    PanelInstallationWorker,
  ],
  exports: [PanelReleasesService],
})
export class PanelUpdatesModule {}
