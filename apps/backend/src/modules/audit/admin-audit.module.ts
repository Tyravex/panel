import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminAuditController } from './admin-audit.controller';
import { AdminAuditService } from './admin-audit.service';
import { AuditRetentionService } from './retention/audit-retention.service';
import { AuditRetentionWorker } from './retention/audit-retention.worker';
import { AuditRetentionController } from './retention/audit-retention.controller';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AdminAuditController, AuditRetentionController],
  providers: [AdminAuditService, AuditRetentionService, AuditRetentionWorker],
})
export class AdminAuditModule {}
