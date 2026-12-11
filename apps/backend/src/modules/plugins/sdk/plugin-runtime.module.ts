import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { PluginRuntimeService } from './plugin-runtime.service';

@Module({
  imports: [PrismaModule],
  providers: [PluginRuntimeService],
  exports: [PluginRuntimeService],
})
export class PluginRuntimeModule {}
