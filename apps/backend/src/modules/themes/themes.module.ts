import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { ThemesService } from './themes.service';
import { AdminThemesController, ThemesController } from './themes.controller';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';

@Module({
  imports: [PrismaModule],
  controllers: [ThemesController, AdminThemesController],
  providers: [ThemesService, CookieMutationOriginGuard],
})
export class ThemesModule {}
