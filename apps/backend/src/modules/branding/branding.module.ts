import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { raw } from 'express';
import { PANEL_BRANDING_UPLOAD_LIMIT } from '@shared/types';
import { PrismaModule } from '@/prisma/prisma.module';
import {
  BrandingController,
  AdminBrandingController,
} from './branding.controller';
import { BrandingService } from './branding.service';
import { BrandingAssetStore } from './assets/branding-asset.store';
import { BrandingHistoryController } from './history/branding-history.controller';
import { BrandingHistoryService } from './history/branding-history.service';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { BrandingStorageController } from './assets/storage/branding-storage.controller';
import { BrandingStorageService } from './assets/storage/branding-storage.service';

@Module({
  imports: [PrismaModule],
  controllers: [
    BrandingController,
    AdminBrandingController,
    BrandingHistoryController,
    BrandingStorageController,
  ],
  providers: [
    BrandingService,
    BrandingAssetStore,
    BrandingHistoryService,
    BrandingStorageService,
    CookieMutationOriginGuard,
  ],
})
export class BrandingModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        raw({
          type: ['image/png', 'image/jpeg', 'image/webp'],
          limit: PANEL_BRANDING_UPLOAD_LIMIT,
          inflate: false,
        }),
      )
      .forRoutes({
        path: 'admin/branding/assets/:kind',
        method: RequestMethod.POST,
      });
  }
}
