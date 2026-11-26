import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { MaintenancePolicy } from '@/modules/system-settings/maintenance/maintenance.policy';
import { OfficialEggUpdateService } from './official-egg-update.service';

@Injectable()
export class OfficialEggUpdateWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OfficialEggUpdateWorker.name);
  private timer?: NodeJS.Timeout;
  private busy = false;
  private stopped = false;
  constructor(
    private readonly updates: OfficialEggUpdateService,
    @Optional() private readonly maintenance?: MaintenancePolicy,
  ) {}
  onModuleInit() {
    this.stopped = false;
    this.timer = setInterval(() => void this.tick(), 60000);
    this.timer.unref();
  }
  async tick() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      if (!(await this.maintenance?.paused('updates')))
        await this.updates.tick(() => !this.stopped);
    } catch {
      this.logger.warn(
        'Official Egg update check failed; see repository status.',
      );
    } finally {
      this.busy = false;
    }
  }
  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }
}
