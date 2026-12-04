import { Module } from '@nestjs/common';
import { ServiceAccessService } from './service-access.service';
@Module({ providers: [ServiceAccessService], exports: [ServiceAccessService] })
export class ServiceAccessModule {}
