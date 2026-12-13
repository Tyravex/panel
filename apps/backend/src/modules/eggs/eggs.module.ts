import { Module } from '@nestjs/common';
import { EggServiceUpdateService } from './catalog/egg-service-update.service';
import { EggServiceUpdateController } from './catalog/egg-service-update.controller';
import { ArtworkModule } from '../artwork/artwork.module';

import { EggsController, EggStatusController } from './eggs.controller';

import { EggLibraryController } from './egg-library.controller';
import { EggsService } from './eggs.service';
import { AdminEggsController } from './admin-eggs.controller';
import { EggRepositorySyncService } from './egg-repository-sync.service';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { EggCatalogController } from './catalog/egg-catalog.controller';
import { EggTagsController } from './catalog/egg-tags.controller';
import { EggTagsService } from './catalog/egg-tags.service';
import { EggLibraryQueryService } from './catalog/egg-library-query.service';
import { EggRepositoryArchiveService } from './catalog/egg-repository-archive.service';
import { EggUpdateSettingsController } from './settings/egg-update-settings.controller';
import { EggUpdateSettingsService } from './settings/egg-update-settings.service';
import { OfficialEggUpdateService } from './settings/official-egg-update.service';
import { OfficialEggUpdateWorker } from './settings/official-egg-update.worker';
import { ApplicationCatalogService } from './catalog/application-catalog.service';
import { ApplicationCatalogController } from './catalog/application-catalog.controller';

@Module({
  exports: [EggsService, EggRepositorySyncService],
  imports: [ArtworkModule],
  controllers: [
    EggServiceUpdateController,
    EggsController,
    EggStatusController,
    EggLibraryController,
    AdminEggsController,
    EggCatalogController,
    EggTagsController,
    EggUpdateSettingsController,
    ApplicationCatalogController,
  ],
  providers: [
    EggServiceUpdateService,
    EggsService,
    EggRepositorySyncService,
    RemoteJsonService,
    EggTagsService,
    EggLibraryQueryService,
    EggRepositoryArchiveService,
    EggUpdateSettingsService,
    OfficialEggUpdateService,
    OfficialEggUpdateWorker,
    ApplicationCatalogService,
  ],
})
export class EggsModule {}
