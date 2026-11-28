import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AdminDomainAssignment, NetworkPage } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { administrationQuery } from '@/infrastructure/http/administration-query';

@Injectable()
export class DomainAssignmentsService {
  constructor(private readonly prisma: PrismaService) {}
  async list(
    input: Record<string, unknown>,
    canReadNodes: boolean,
  ): Promise<NetworkPage<AdminDomainAssignment>> {
    const query = administrationQuery(input, ['status']);
    if (
      (query.nodeId && !canReadNodes) ||
      (input.status !== undefined &&
        (typeof input.status !== 'string' ||
          ![
            'PENDING',
            'VERIFYING',
            'ACTIVE',
            'ERROR',
            'REMOVING',
            'RELEASED',
          ].includes(input.status)))
    )
      throw new BadRequestException('NETWORK_INVALID_INPUT');
    const where: Prisma.ServiceDomainWhereInput = {
      ...(query.nodeId ? { service: { nodeId: query.nodeId } } : {}),
      ...(input.status
        ? { status: input.status }
        : { status: { not: 'RELEASED' } }),
      ...(query.search
        ? {
            OR: [
              { hostname: { contains: query.search, mode: 'insensitive' } },
              { alias: { contains: query.search, mode: 'insensitive' } },
              {
                service: {
                  name: { contains: query.search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.serviceDomain.count({ where }),
      this.prisma.serviceDomain.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          hostname: true,
          alias: true,
          kind: true,
          status: true,
          isPrimary: true,
          checkedAt: true,
          errorCode: true,
          service: {
            select: {
              id: true,
              name: true,
              nodeId: true,
              node: canReadNodes ? { select: { id: true, name: true } } : false,
              portAllocation: { select: { hostPort: true, nodeId: true } },
            },
          },
        },
      }),
    ]);
    return {
      total,
      page: query.page,
      pageSize: query.pageSize,
      items: rows.map((row) => ({
        id: row.id,
        hostname: row.hostname,
        alias: row.alias,
        kind: row.kind as AdminDomainAssignment['kind'],
        status: row.status as AdminDomainAssignment['status'],
        isPrimary: row.isPrimary,
        checkedAt: row.checkedAt?.toISOString() ?? null,
        errorCode: row.errorCode,
        service: { id: row.service.id, name: row.service.name },
        node: row.service.node ?? null,
        port:
          row.service.portAllocation?.nodeId === row.service.nodeId
            ? (row.service.portAllocation?.hostPort ?? null)
            : null,
      })),
    };
  }
}
