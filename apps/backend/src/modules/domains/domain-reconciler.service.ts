import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import { CloudflareDnsProvider } from './dns/cloudflare-dns.provider';
import { DomainResolver } from './dns/domain-resolver';
import { desiredRecords } from './dns/domain-records';
import { domainNetwork } from './policy/domain-network';
import { serviceDnsEndpoint } from '@/modules/node-network/addresses/service-address';
import { DomainAccessService } from './domain-access.service';
import { DomainAdminService } from './domain-admin.service';

@Injectable()
export class DomainReconcilerService {
  private readonly logger = new Logger(DomainReconcilerService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly resolver: DomainResolver,
    private readonly cloudflare: CloudflareDnsProvider,
    private readonly access: DomainAccessService,
    private readonly admin: DomainAdminService,
  ) {}
  async check(
    serviceId: string,
    domainId: string,
    ownerId?: number,
    force = false,
  ) {
    await this.access.service(
      serviceId,
      ownerId,
      undefined,
      'service:domains:manage',
    );
    const settings = await this.admin.settings();
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + 180000);
    const domain = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      await this.access.service(
        serviceId,
        ownerId,
        tx,
        'service:domains:manage',
      );
      const claimed = await tx.serviceDomain.updateMany({
        where: {
          id: domainId,
          serviceId,
          status: { not: 'RELEASED' },
          ...(settings.enabled ? {} : { status: 'REMOVING' }),
          AND: [
            { OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
            {
              OR: [
                { checkedAt: null },
                {
                  checkedAt: {
                    lt: new Date(now.getTime() - (force ? 30000 : 300000)),
                  },
                },
              ],
            },
          ],
        },
        data: { leaseUntil, checkedAt: now },
      });
      if (!claimed.count) throw new ConflictException('DOMAIN_BUSY');
      return tx.serviceDomain.findUniqueOrThrow({
        where: { id: domainId },
        include: {
          zone: true,
          service: {
            include: {
              node: { include: { domainEndpoint: true } },
              portAllocation: { include: { address: true } },
              minecraftConfiguration: true,
              egg: { select: { manifest: true } },
            },
          },
        },
      });
    });
    const removing = domain.status === 'REMOVING';
    if (!removing)
      await this.prisma.serviceDomain.updateMany({
        where: { id: domainId, leaseUntil },
        data: { status: 'VERIFYING' },
      });
    try {
      if (removing) {
        if (domain.kind === 'MANAGED' && domain.zone?.provider === 'CLOUDFLARE')
          await this.cloudflare.remove(
            domain.zone,
            domain.id,
            domain.hostname,
            domain.providerRecords,
          );
        // Manual DNS must be removed by the zone owner before releasing the name.
        else if (
          domain.kind === 'MANAGED' &&
          !(await this.resolver.absent(domain.hostname))
        )
          throw new Error('DOMAIN_MANUAL_CLEANUP_REQUIRED');
        await this.finish(domainId, leaseUntil, {
          status: 'RELEASED',
          releasedAt: now,
          errorCode: null,
        });
        return { status: 'RELEASED' };
      }
      if (domain.kind === 'MANAGED' && !domain.zone?.enabled)
        throw new Error('DOMAIN_ZONE_UNAVAILABLE');
      const allocation = domain.service.portAllocation;
      if (
        !allocation ||
        allocation.nodeId !== domain.service.nodeId ||
        !serviceDnsEndpoint(domain.service)
      )
        throw new Error('DOMAIN_ENDPOINT_REQUIRED');
      const records = desiredRecords(
        domain.hostname,
        serviceDnsEndpoint(domain.service),
        allocation.hostPort,
        domainNetwork(domain.service),
      );
      if (
        domain.kind === 'CUSTOM' &&
        !(await this.resolver.owns(domain.hostname, domain.challenge))
      ) {
        await this.finish(domainId, leaseUntil, {
          status: 'PENDING',
          errorCode: 'DOMAIN_OWNERSHIP_PENDING',
          verifiedAt: null,
        });
        return { status: 'PENDING' };
      }
      const verifiedAt = now;
      let ids: string[] | undefined;
      if (domain.kind === 'MANAGED' && domain.zone?.provider === 'CLOUDFLARE')
        ids = await this.cloudflare.apply(
          domain.zone,
          domainId,
          records,
          domain.providerRecords,
        );
      const matches = await this.resolver.matches(records);
      await this.finish(domainId, leaseUntil, {
        status: matches ? 'ACTIVE' : 'PENDING',
        errorCode: matches ? null : 'DOMAIN_DNS_PENDING',
        verifiedAt,
        ...(ids ? { providerRecords: ids } : {}),
      });
      return { status: matches ? 'ACTIVE' : 'PENDING' };
    } catch (error) {
      const code =
        error instanceof Error && /^DOMAIN_[A-Z_]+$/.test(error.message)
          ? error.message
          : 'DOMAIN_CHECK_FAILED';
      await this.finish(domainId, leaseUntil, {
        status: removing ? 'REMOVING' : 'ERROR',
        errorCode: code,
      });
      this.logger.warn(`Domain reconciliation ${domainId}: ${code}`);
      return { status: removing ? 'REMOVING' : 'ERROR' };
    }
  }
  private finish(
    id: string,
    leaseUntil: Date,
    data: Prisma.ServiceDomainUpdateManyMutationInput,
  ) {
    // Fencing prevents an expired worker from overwriting a subsequent claim.
    return this.prisma.serviceDomain.updateMany({
      where: { id, leaseUntil },
      data: { ...data, leaseUntil: null },
    });
  }
}
