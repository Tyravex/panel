import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class PanelUpdateLock {
  private cache?: { until: number; busy: boolean };
  constructor(private readonly prisma: PrismaService) {}
  async busy() {
    if (this.cache && this.cache.until > Date.now()) return this.cache.busy;
    const row = await this.prisma.systemTask.findFirst({
      where: {
        kind: 'PANEL_UPDATE',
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
