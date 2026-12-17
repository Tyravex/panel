import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { ServiceOrganizationController } from './service-organization.controller';
import { ServiceOrganizationService } from './service-organization.service';
@Module({
  imports: [PrismaModule],
  controllers: [ServiceOrganizationController],
  providers: [ServiceOrganizationService],
})
export class ServiceOrganizationModule {}
