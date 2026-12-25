import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ApplicationCatalogService } from './application-catalog.service';

@Controller('eggs/applications')
@UseGuards(JwtAuthGuard)
export class ApplicationCatalogController {
  constructor(private readonly catalog: ApplicationCatalogService) {}
  @Get() get() {
    return this.catalog.get();
  }
}
