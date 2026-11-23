import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { DomainAdminService } from './domain-admin.service';
import { DomainReconcilerService } from './domain-reconciler.service';
import { ServiceDomainsService } from './service-domains.service';

@Injectable()
export class DomainWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private automaticCursor: string | undefined;
  private readonly logger = new Logger(DomainWorker.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly admin: DomainAdminService,
    private readonly domains: ServiceDomainsService,
    private readonly reconciler: DomainReconcilerService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const settings = await this.admin.settings();
      if (settings.enabled) {
        const services = await this.prisma.service.findMany({
          where: {
            userId: { not: null },
            minecraftConfiguration: { isNot: null },
            portAllocation: { isNot: null },
            domains: { none: { kind: 'MANAGED' } },
            ...(this.automaticCursor
              ? { id: { gt: this.automaticCursor } }
              : {}),
          },
          select: { id: true },
          take: 20,
          orderBy: { id: 'asc' },
        });
        this.automaticCursor =
          services.length === 20 ? services[services.length - 1].id : undefined;
        for (const service of services)
          try {
            await this.domains.automatic(service.id);
          } catch {
            /* Another worker or a plan restriction may already own the reservation. */
          }
      }
      const pending = await this.prisma.serviceDomain.findMany({
        where: {
          status: settings.enabled ? { not: 'RELEASED' } : 'REMOVING',
          AND: [
            {
              OR: [
                { checkedAt: null },
                { checkedAt: { lt: new Date(Date.now() - 300000) } },
              ],
            },
            { OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }] },
          ],
        },
        select: { id: true, serviceId: true },
        take: 20,
        orderBy: [
          { checkedAt: { sort: 'asc', nulls: 'first' } },
          { createdAt: 'asc' },
        ],
      });
      for (const domain of pending)
        try {
          await this.reconciler.check(domain.serviceId, domain.id);
        } catch {
          /* Claims and retries remain persisted for the next tick. */
        }
      await this.prisma.serviceDomain.deleteMany({
        where: {
          status: 'RELEASED',
          releasedAt: {
            lt: new Date(Date.now() - settings.cooldownDays * 86400000),
          },
        },
      });
    } catch {
      this.logger.warn(
        'Domain worker unavailable; persisted reservations are retained',
      );
    } finally {
      this.running = false;
    }
  }
}
