import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AdminNetworkNode,
  AdminNetworkPool,
  NetworkPage,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { administrationQuery } from '@/infrastructure/http/administration-query';
import {
  addressCounts,
  toNodeAddress,
} from '../addresses/node-addresses.service';

@Injectable()
export class NetworkAdministrationService {
  constructor(private readonly prisma: PrismaService) {}
  async nodes(
    input: Record<string, unknown>,
  ): Promise<NetworkPage<AdminNetworkNode>> {
    const query = administrationQuery(input);
    const where: Prisma.NodeWhereInput = {
      ...(query.nodeId ? { id: query.nodeId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              {
                connectionHost: { contains: query.search, mode: 'insensitive' },
              },
              {
                addresses: {
                  some: {
                    OR: [
                      { host: { contains: query.search, mode: 'insensitive' } },
                      { name: { contains: query.search, mode: 'insensitive' } },
                      {
                        alias: { contains: query.search, mode: 'insensitive' },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.node.count({ where }),
      this.prisma.node.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          connectionHost: true,
          addresses: {
            orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
            include: { _count: { select: addressCounts } },
          },
          domainEndpoint: {
            select: { hostname: true, ipv4: true, ipv6: true },
          },
          _count: {
            select: {
              portPools: true,
              servicePortAllocations: true,
              portReservations: true,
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
        name: row.name,
        connectionHost: row.connectionHost,
        addresses: row.addresses.map(toNodeAddress),
        endpoint: row.domainEndpoint,
        pools: row._count.portPools,
        primaryPorts: row._count.servicePortAllocations,
        reservations: row._count.portReservations,
      })),
    };
  }
  async pools(
    input: Record<string, unknown>,
  ): Promise<NetworkPage<AdminNetworkPool>> {
    const query = administrationQuery(input, ['protocol']);
    if (
      input.protocol !== undefined &&
      (typeof input.protocol !== 'string' ||
        !['tcp', 'udp'].includes(input.protocol))
    )
      throw new BadRequestException('NETWORK_INVALID_INPUT');
    const where: Prisma.NodePortPoolWhereInput = {
      ...(query.nodeId ? { nodeId: query.nodeId } : {}),
      ...(input.protocol ? { protocol: input.protocol } : {}),
      ...(query.search
        ? {
            OR: [
              { label: { contains: query.search, mode: 'insensitive' } },
              {
                node: { name: { contains: query.search, mode: 'insensitive' } },
              },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.nodePortPool.count({ where }),
      this.prisma.nodePortPool.findMany({
        where,
        skip: query.skip,
        take: query.pageSize,
        orderBy: [
          { nodeId: 'asc' },
          { protocol: 'asc' },
          { startPort: 'asc' },
          { id: 'asc' },
        ],
        include: {
          node: { select: { id: true, name: true, connectionHost: true } },
          address: { select: { name: true } },
          _count: { select: { exclusions: true } },
        },
      }),
    ]);
    // One bounded query counts occupancy across both allocation tables, including legacy collisions only once.
    const used = rows.length
      ? await this.prisma.$queryRaw<
          { id: string; count: bigint; blocked: bigint }[]
        >`
      SELECT pool."id", (
        SELECT count(DISTINCT taken."hostPort") FROM (
          SELECT "hostPort" FROM "ServicePortAllocation" WHERE "nodeId" = pool."nodeId" AND "protocol" = pool."protocol" AND "hostPort" BETWEEN pool."startPort" AND pool."endPort"
          AND (pool."bindIp" = '0.0.0.0' OR "bindIp" IN ('0.0.0.0', '::', pool."bindIp"))
          UNION ALL
          SELECT "hostPort" FROM "NodePortReservation" WHERE "nodeId" = pool."nodeId" AND "protocol" = pool."protocol" AND "hostPort" BETWEEN pool."startPort" AND pool."endPort"
          AND (pool."bindIp" = '0.0.0.0' OR "bindIp" IN ('0.0.0.0', '::', pool."bindIp"))
        ) taken
      ) AS count,
      (SELECT count(*) FROM "NodePortExclusion" excluded WHERE excluded."poolId" = pool."id"
        AND NOT EXISTS (SELECT 1 FROM "ServicePortAllocation" a WHERE a."nodeId" = pool."nodeId" AND a."protocol" = pool."protocol" AND a."hostPort" = excluded."hostPort" AND (pool."bindIp" IN ('0.0.0.0', '::') OR a."bindIp" IN ('0.0.0.0', '::', pool."bindIp")))
        AND NOT EXISTS (SELECT 1 FROM "NodePortReservation" r WHERE r."nodeId" = pool."nodeId" AND r."protocol" = pool."protocol" AND r."hostPort" = excluded."hostPort" AND (pool."bindIp" IN ('0.0.0.0', '::') OR r."bindIp" IN ('0.0.0.0', '::', pool."bindIp")))
      ) AS blocked FROM "NodePortPool" pool WHERE pool."id" IN (${Prisma.join(rows.map((row) => row.id))})`
      : [];
    const occupancy = new Map(used.map((row) => [row.id, Number(row.count)]));
    const blocked = new Map(used.map((row) => [row.id, Number(row.blocked)]));
    return {
      total,
      page: query.page,
      pageSize: query.pageSize,
      items: rows.map((row) => ({
        id: row.id,
        node: row.node,
        protocol: row.protocol as 'tcp' | 'udp',
        startPort: row.startPort,
        endPort: row.endPort,
        label: row.label,
        isEnabled: row.isEnabled,
        addressId: row.addressId,
        addressName: row.address?.name,
        bindIp: row.bindIp,
        usedPorts: occupancy.get(row.id) ?? 0,
        unavailablePorts:
          (occupancy.get(row.id) ?? 0) + (blocked.get(row.id) ?? 0),
        excludedPorts: row._count.exclusions,
      })),
    };
  }
}
