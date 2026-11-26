import { Controller, Get, Header } from '@nestjs/common';
import { MaintenancePolicy } from './maintenance.policy';

@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly policy: MaintenancePolicy) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async read() {
    const value = await this.policy.status();
    return {
      active: value.active,
      mode: value.active ? value.mode : 'off',
      messagePl: value.messagePl,
      messageEn: value.messageEn,
      startsAt: value.startsAt,
      endsAt: value.endsAt,
      serverTime: value.serverTime,
    };
  }
}
