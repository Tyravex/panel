import {
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { AuditRetentionService } from './audit-retention.service';

@Injectable()
export class AuditRetentionWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  private readonly logger = new Logger(AuditRetentionWorker.name);
  constructor(private readonly retention: AuditRetentionService) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 15 * 60000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.active;
  }
  tick() {
    if (this.active) return this.active;
    this.active = this.retention
      .expireBatch()
      .then(() => undefined)
      .catch(() => {
        this.logger.warn(
          'Audit expiry deferred; settings or database are unavailable.',
        );
      })
      .finally(() => {
        this.active = undefined;
      });
    return this.active;
  }
}
