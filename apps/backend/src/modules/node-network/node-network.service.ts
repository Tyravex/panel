import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import type { NodeNetworkView, ServiceNetworkView } from '@shared/types';
import { object } from '../domains/policy/domain-validation';
import {
  addressScope,
  connectionAddress,
  connectionHost,
  networkLabel,
  poolInput,
  port,
  protocol,
} from './network-validation';

@Injectable()
export class NodeNetworkService {
  constructor(private readonly prisma: PrismaService) {}
  async get(
    nodeId: string,
    includeServices: boolean,
  ): Promise<NodeNetworkView> {
    const node = await this.prisma.node.findUnique({
      where: { id: nodeId },
      select: { id: true, name: true, connectionHost: true },
    });
    if (!node) throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
    const [pools, primary, reservations, services] = await Promise.all([
      this.prisma.nodePortPool.findMany({
        where: { nodeId },
        orderBy: [{ protocol: 'asc' }, { startPort: 'asc' }],
      }),
      this.prisma.servicePortAllocation.findMany({
        where: { nodeId },
        include: { service: { select: { name: true, installStatus: true } } },
      }),
      this.prisma.nodePortReservation.findMany({
        where: { nodeId },
        include: { service: { select: { name: true } } },
        orderBy: { hostPort: 'asc' },
      }),
      includeServices
        ? this.prisma.service.findMany({
            where: { nodeId },
            select: { id: true, name: true, installStatus: true },
            orderBy: { name: 'asc' },
          })
        : [],
    ]);
    return {
      nodeId,
      nodeName: node.name,
      connectionHost: node.connectionHost,
      pools: pools as NodeNetworkView['pools'],
      services,
      allocations: [
        ...primary.map((row) => ({
          id: includeServices
            ? `primary:${row.serviceId}`
            : `primary:${row.hostPort}`,
          port: row.hostPort,
          protocol: row.protocol as 'tcp' | 'udp',
          serviceId: includeServices ? row.serviceId : null,
          serviceName: includeServices ? row.service.name : null,
          label: includeServices
            ? row.protocol === 'udp'
              ? 'Valheim'
              : 'Minecraft'
            : '',
          published: row.service.installStatus === 'INSTALLED',
          primary: true,
        })),
        ...reservations.map((row) => ({
          id: row.id,
          port: row.hostPort,
          protocol: row.protocol as 'tcp' | 'udp',
          serviceId: includeServices ? row.serviceId : null,
          serviceName: includeServices ? row.service.name : null,
          label: includeServices ? row.label : '',
          published:
            row.label === 'valheim-query' &&
            primary.some(
              (item) =>
                item.serviceId === row.serviceId &&
                item.protocol === 'udp' &&
                item.hostPort + 1 === row.hostPort &&
                item.service.installStatus === 'INSTALLED',
            ),
          primary: false,
        })),
      ],
    };
  }
  async host(actorId: number, nodeId: string, input: unknown) {
    const body = object(input, ['connectionHost']);
    const host = connectionHost(body.connectionHost);
    return this.prisma.$transaction(async (tx) => {
      const node = await tx.node.findUnique({
        where: { id: nodeId },
        select: { id: true },
      });
      if (!node) throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
      await tx.node.update({
        where: { id: nodeId },
        data: { connectionHost: host },
      });
      await this.audit(tx, actorId, 'NODE_CONNECTION_UPDATED', nodeId);
      return { connectionHost: host };
    });
  }
  async pool(actorId: number, nodeId: string, input: unknown) {
    const data = poolInput(input);
    return this.prisma.$transaction(async (tx) => {
      await this.lockNode(tx, nodeId);
      if (
        await tx.nodePortPool.count({
          where: {
            nodeId,
            protocol: data.protocol,
            startPort: { lte: data.endPort },
            endPort: { gte: data.startPort },
          },
        })
      )
        throw new ConflictException('NETWORK_POOL_OVERLAP');
      if ((await tx.nodePortPool.count({ where: { nodeId } })) >= 100)
        throw new BadRequestException('NETWORK_POOL_LIMIT');
      const row = await tx.nodePortPool.create({ data: { nodeId, ...data } });
      await this.audit(tx, actorId, 'NODE_PORT_POOL_ADDED', nodeId);
      return row;
    });
  }
  async togglePool(
    actorId: number,
    nodeId: string,
    poolId: string,
    input: unknown,
  ) {
    const body = object(input, ['isEnabled']);
    if (typeof body.isEnabled !== 'boolean')
      throw new BadRequestException('NETWORK_INVALID_INPUT');
    return this.prisma.$transaction(async (tx) => {
      await this.lockNode(tx, nodeId);
      const result = await tx.nodePortPool.updateMany({
        where: { id: poolId, nodeId },
        data: { isEnabled: body.isEnabled as boolean },
      });
      if (!result.count) throw new NotFoundException('NETWORK_POOL_NOT_FOUND');
      await this.audit(tx, actorId, 'NODE_PORT_POOL_UPDATED', nodeId);
      return { updated: true };
    });
  }
  async removePool(actorId: number, nodeId: string, poolId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockNode(tx, nodeId);
      const pool = await tx.nodePortPool.findFirst({
        where: { id: poolId, nodeId },
      });
      if (!pool) throw new NotFoundException('NETWORK_POOL_NOT_FOUND');
      const where = {
        nodeId,
        protocol: pool.protocol,
        hostPort: { gte: pool.startPort, lte: pool.endPort },
      };
      if (
        (await tx.servicePortAllocation.count({ where })) ||
        (await tx.nodePortReservation.count({ where }))
      )
        throw new ConflictException('NETWORK_POOL_IN_USE');
      await tx.nodePortPool.delete({ where: { id: poolId } });
      await this.audit(tx, actorId, 'NODE_PORT_POOL_REMOVED', nodeId);
      return { removed: true };
    });
  }
  async reserve(actorId: number, nodeId: string, input: unknown) {
    const body = object(input, ['serviceId', 'port', 'protocol', 'label']);
    if (typeof body.serviceId !== 'string' || body.serviceId.length > 100)
      throw new BadRequestException('NETWORK_INVALID_INPUT');
    const serviceId = body.serviceId;
    const hostPort = port(body.port);
    const transport = protocol(body.protocol);
    const label = networkLabel(body.label);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      const service = await tx.service.findUnique({
        where: { id: serviceId },
        select: { nodeId: true },
      });
      if (!service || service.nodeId !== nodeId)
        throw new BadRequestException('NETWORK_SERVICE_NODE_MISMATCH');
      await this.lockNode(tx, nodeId);
      if (
        !(await tx.nodePortPool.count({
          where: {
            nodeId,
            protocol: transport,
            isEnabled: true,
            startPort: { lte: hostPort },
            endPort: { gte: hostPort },
          },
        }))
      )
        throw new ConflictException('NETWORK_PORT_OUTSIDE_POOL');
      const where = { nodeId, hostPort, protocol: transport };
      if (
        (await tx.servicePortAllocation.count({ where })) ||
        (await tx.nodePortReservation.count({ where }))
      )
        throw new ConflictException('NETWORK_PORT_IN_USE');
      if ((await tx.nodePortReservation.count({ where: { serviceId } })) >= 20)
        throw new ConflictException('NETWORK_RESERVATION_LIMIT');
      const row = await tx.nodePortReservation.create({
        data: { nodeId, serviceId, hostPort, protocol: transport, label },
      });
      await this.audit(tx, actorId, 'NODE_PORT_RESERVED', nodeId);
      return row;
    });
  }
  async release(actorId: number, nodeId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockNode(tx, nodeId);
      if (
        await tx.nodePortReservation.findFirst({
          where: { id, nodeId, label: 'valheim-query' },
        })
      )
        throw new ConflictException('NETWORK_MANAGED_PORT');
      const result = await tx.nodePortReservation.deleteMany({
        where: { id, nodeId },
      });
      if (!result.count)
        throw new NotFoundException('NETWORK_RESERVATION_NOT_FOUND');
      await this.audit(tx, actorId, 'NODE_PORT_RELEASED', nodeId);
      return { released: true };
    });
  }
  async service(
    serviceId: string,
    ownerId?: number,
  ): Promise<ServiceNetworkView> {
    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
        ...(ownerId === undefined ? {} : { userId: ownerId }),
      },
      include: {
        node: { include: { domainEndpoint: true } },
        portAllocation: true,
        portReservations: true,
      },
    });
    if (!service) throw new NotFoundException('NETWORK_SERVICE_NOT_FOUND');
    const host =
      service.node?.connectionHost ??
      service.node?.domainEndpoint?.hostname ??
      null;
    return {
      serviceId,
      connectionHost: host,
      addressScope: host ? addressScope(host) : null,
      allocations: [
        ...(service.portAllocation &&
        service.portAllocation.nodeId === service.nodeId
          ? [
              {
                port: service.portAllocation.hostPort,
                protocol: service.portAllocation.protocol as 'tcp' | 'udp',
                label:
                  service.portAllocation.protocol === 'udp'
                    ? 'Valheim'
                    : 'Minecraft',
                published: service.installStatus === 'INSTALLED',
                address: host
                  ? connectionAddress(host, service.portAllocation.hostPort)
                  : null,
              },
            ]
          : []),
        ...service.portReservations
          .filter((row) => row.nodeId === service.nodeId)
          .map((row) => ({
            port: row.hostPort,
            protocol: row.protocol as 'tcp' | 'udp',
            label: row.label,
            published:
              row.label === 'valheim-query' &&
              service.installStatus === 'INSTALLED' &&
              service.portAllocation?.protocol === 'udp' &&
              service.portAllocation.hostPort + 1 === row.hostPort,
            address: host ? connectionAddress(host, row.hostPort) : null,
          })),
      ],
    };
  }
  private async lockNode(tx: Prisma.TransactionClient, nodeId: string) {
    if (
      !(
        await tx.$queryRaw<
          { id: string }[]
        >`SELECT "id" FROM "Node" WHERE "id" = ${nodeId} FOR UPDATE`
      ).length
    )
      throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
  }
  private audit(
    tx: Prisma.TransactionClient,
    actorId: number,
    action: string,
    id: string,
  ) {
    return tx.adminAuditLog.create({
      data: { actorId, action, targetType: 'NODE', targetId: id },
    });
  }
}
