import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ServiceInstallStatus } from '@prisma/client';
import type { NodeServicesPage } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { serviceConnectionAddress } from '@/modules/services/projections/service-connection-address';

@Injectable()
export class NodeServicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    nodeId: string,
    input: Record<string, unknown>,
  ): Promise<NodeServicesPage> {
    const page = input.page === undefined ? 1 : Number(input.page);
    if (
      Object.keys(input).some(
        (key) => !['page', 'search', 'status'].includes(key),
      ) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000 ||
      (input.page !== undefined &&
        (typeof input.page !== 'string' || !/^\d+$/.test(input.page))) ||
      (input.search !== undefined &&
        (typeof input.search !== 'string' || input.search.length > 100)) ||
      (input.status !== undefined &&
        !Object.values(ServiceInstallStatus).includes(
          input.status as ServiceInstallStatus,
        ))
    )
      throw new BadRequestException('NODE_SERVICES_INVALID_QUERY');
    if (
      !(await this.prisma.node.findUnique({
        where: { id: nodeId },
        select: { id: true },
      }))
    )
      throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
    const search = typeof input.search === 'string' ? input.search.trim() : '';
    const where: Prisma.ServiceWhereInput = {
      nodeId,
      ...(input.status
        ? { installStatus: input.status as ServiceInstallStatus }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' as const } },
              { id: { contains: search } },
            ],
          }
        : {}),
    };
    const pageSize = 20;
    const [total, rows] = await Promise.all([
      this.prisma.service.count({ where }),
      this.prisma.service.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          nodeId: true,
          installStatus: true,
          egg: { select: { id: true, name: true, version: true } },
          node: {
            select: {
              connectionHost: true,
              domainEndpoint: { select: { hostname: true } },
            },
          },
          minecraftConfiguration: { select: { serviceId: true } },
          domains: {
            where: { isPrimary: true, status: 'ACTIVE' },
            take: 1,
            orderBy: { createdAt: 'asc' },
            select: { hostname: true },
          },
          portAllocation: {
            select: {
              nodeId: true,
              hostPort: true,
              protocol: true,
              address: {
                select: { host: true, alias: true, ipv4: true, ipv6: true },
              },
            },
          },
          portReservations: {
            select: { hostPort: true, protocol: true },
            orderBy: { hostPort: 'asc' },
          },
        },
      }),
    ]);
    return {
      total,
      page,
      pageSize,
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        installStatus: row.installStatus,
        egg: row.egg,
        connectionAddress: serviceConnectionAddress(row),
        ports: [
          ...(row.portAllocation
            ? [
                {
                  port: row.portAllocation.hostPort,
                  protocol: row.portAllocation.protocol,
                  primary: true,
                },
              ]
            : []),
          ...row.portReservations.map((port) => ({
            port: port.hostPort,
            protocol: port.protocol,
            primary: false,
          })),
        ],
      })),
    };
  }
}
