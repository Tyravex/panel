import {
  Injectable,
  ServiceUnavailableException,
  Optional,
} from '@nestjs/common';
import { PanelUpdateLock } from '@/modules/panel-updates/execution/update-lock';
import { activeMaintenance } from '@shared/types';
import { ConfigurationRepository } from '../configuration/configuration.repository';

@Injectable()
export class MaintenancePolicy {
  constructor(
    private readonly configuration: ConfigurationRepository,
    @Optional() private readonly updater?: PanelUpdateLock,
  ) {}
  async status() {
    const { value } = await this.configuration.read('maintenance');
    return {
      ...value,
      active: activeMaintenance(value),
      serverTime: new Date().toISOString(),
      updateLocked: (await this.updater?.busy()) ?? false,
    };
  }
  async paused(operation: 'installations' | 'updates' | 'schedules') {
    const value = await this.status();
    if (value.updateLocked) return true;
    return (
      value.active &&
      (operation === 'installations'
        ? value.pauseInstallations
        : operation === 'updates'
          ? value.pauseUpdates
          : value.pauseSchedules)
    );
  }
  async assertAllowed(operation: 'installations' | 'updates' | 'schedules') {
    if (await this.paused(operation))
      throw new ServiceUnavailableException('MAINTENANCE_OPERATION_PAUSED');
  }
}
