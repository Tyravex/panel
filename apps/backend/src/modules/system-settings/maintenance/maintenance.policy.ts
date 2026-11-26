import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { activeMaintenance } from '@shared/types';
import { ConfigurationRepository } from '../configuration/configuration.repository';

@Injectable()
export class MaintenancePolicy {
  constructor(private readonly configuration: ConfigurationRepository) {}
  async status() {
    const { value } = await this.configuration.read('maintenance');
    return {
      ...value,
      active: activeMaintenance(value),
      serverTime: new Date().toISOString(),
    };
  }
  async paused(operation: 'installations' | 'updates' | 'schedules') {
    const value = await this.status();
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
