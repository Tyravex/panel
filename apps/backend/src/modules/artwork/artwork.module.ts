import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { raw } from 'express';
import { PrismaModule } from '@/prisma/prisma.module';
import { ArtworkController } from './artwork.controller';
import { ArtworkService } from './artwork.service';
import { ArtworkStore } from './artwork.store';
import { EggArtworkController } from './eggs/egg-artwork.controller';
import { EggArtworkImportService } from './eggs/egg-artwork-import.service';
import { EggArtworkDownloadService } from './eggs/egg-artwork-download.service';
@Module({
  imports: [PrismaModule],
  controllers: [ArtworkController, EggArtworkController],
  providers: [
    ArtworkService,
    ArtworkStore,
    EggArtworkImportService,
    EggArtworkDownloadService,
  ],
  exports: [EggArtworkImportService],
})
export class ArtworkModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        raw({
          type: ['image/png', 'image/jpeg', 'image/webp'],
          limit: 5 * 1024 * 1024,
          inflate: false,
        }),
      )
      .forRoutes({ path: 'admin/artwork/assets', method: RequestMethod.POST });
  }
}
