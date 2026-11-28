import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class DomainAccessService {
  constructor(private readonly prisma: PrismaService) {}
  async service(
    id: string,
    ownerId?: number,
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    const service = await tx.service.findFirst({
      where: { id, ...(ownerId === undefined ? {} : { userId: ownerId }) },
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
