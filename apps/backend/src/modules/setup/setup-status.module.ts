import { Controller, Get, Header, Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';
import type { SetupStatus } from '@shared/types';

@Controller('setup')
class SetupStatusController {
  constructor(private readonly db: PrismaService) {}
  @Get('status')
  @Header('Cache-Control', 'no-store')
  async status(): Promise<SetupStatus> {
    let language: 'en' | 'pl' = 'en';
    let timeZone = '';
    try {
      const row = await this.db.panelInstallation.findUnique({
        where: { id: 1 },
        select: { defaultLanguage: true, timeZone: true },
      });
      if (row) {
        language = row.defaultLanguage === 'pl' ? 'pl' : 'en';
        timeZone = row.timeZone;
      }
    } catch (error) {
      // Older installations need not migrate merely to keep their setup disabled.
      if (
        !error ||
        typeof error !== 'object' ||
        !('code' in error) ||
        error.code !== 'P2021'
      )
        throw error;
    }
    return {
      required: false,
      ready: true,
      defaultLanguage: language,
      timeZone,
    };
  }
}
@Module({ imports: [PrismaModule], controllers: [SetupStatusController] })
export class SetupStatusModule {}
