import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

/** A short-lived busy-state cache, not the authoritative cross-process installation lock. */
@Injectable()
export class PanelUpdateLock {
  private cache?: { until: number; busy: boolean };
  constructor(private readonly prisma: PrismaService) {}
  async busy() {
    if (this.cache && this.cache.until > Date.now()) return this.cache.busy;
    const row = await this.prisma.systemTask.findFirst({
      where: {
        kind: 'PANEL_UPDATE',
        // Unknown outcomes remain blocking until reconciled; timeout alone cannot authorize another install.
        status: { in: ['UPDATE_RUNNING', 'UPDATE_UNKNOWN'] },
        payload: { path: ['operation'], equals: 'INSTALL' },
      },
      select: { id: true },
    });
    const busy = !!row;
    this.cache = { until: Date.now() + 1000, busy };
    return busy;
  }
  clear() {
    this.cache = undefined;
  }
}
