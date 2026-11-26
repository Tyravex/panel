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

@Module({
  imports: [PrismaModule],
  controllers: [BrandingController, AdminBrandingController],
  providers: [BrandingService, BrandingAssetStore],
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
