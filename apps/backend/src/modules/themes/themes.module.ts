import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { ThemesService } from './themes.service';
import { AdminThemesController, ThemesController } from './themes.controller';

@Module({
  imports: [PrismaModule],
  controllers: [ThemesController, AdminThemesController],
  providers: [ThemesService],
})
export class ThemesModule {}
