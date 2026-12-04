import {
  Controller,
  Get,
  Post,
  Module,
  UseGuards,
  Header,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { PanelReleasesService } from './panel-releases.service';
@Controller('admin/panel-updates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions('settings:read')
export class PanelUpdatesController {
  constructor(private readonly releases: PanelReleasesService) {}
  @Get() @Header('Cache-Control', 'no-store') get() {
    return this.releases.get();
  }
  @Post('check') @Permissions('settings:manage') check() {
    return this.releases.get(true);
  }
}
@Module({
  controllers: [PanelUpdatesController],
  providers: [PanelReleasesService],
  exports: [PanelReleasesService],
})
export class PanelUpdatesModule {}
