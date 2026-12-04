import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { resolveServiceAccess } from '../services/access/service-access.service';

@Injectable()
export class DomainAccessService {
  constructor(private readonly prisma: PrismaService) {}
  async service(
    id: string,
    ownerId?: number,
    tx: Prisma.TransactionClient = this.prisma,
    permission: string = 'service:domains:view',
  ) {
    if (ownerId !== undefined)
      await resolveServiceAccess(tx, ownerId, id, permission);
    const service = await tx.service.findFirst({
      where: { id },
      include: {
        egg: { select: { key: true, manifest: true } },
        node: { include: { domainEndpoint: true } },
        portAllocation: { include: { address: true } },
        minecraftConfiguration: true,
        domainPolicy: true,
      },
    });
    if (!service) throw new NotFoundException('DOMAIN_SERVICE_NOT_FOUND');
    return service;
  }
}
