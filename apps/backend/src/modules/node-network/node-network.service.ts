import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import {
  resolveEggNetwork,
  type EggManifest,
  type NodeNetworkView,
  type ServiceNetworkView,
} from '@shared/types';
import { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { networkBindings, networkBlockers } from './service-network.policy';
import { inspectPublication } from './port-publication';
import { adoptLegacyAddress } from './addresses/adopt-legacy-address';
import { lockAddressDomains } from './addresses/address-domain-lock';
import { object } from '../domains/policy/domain-validation';
import {
  selectNodeAddress,
  bindingConflictWhere,
  WILDCARD_BIND,
} from './addresses/address-policy';
import {
  addressCounts,
  toNodeAddress,
} from './addresses/node-addresses.service';
import {
  addressScope,
  connectionAddress,
  connectionHost,
  networkLabel,
  poolInput,
  port,
  protocol,
  networkAddressId,
} from './network-validation';

@Injectable()
export class NodeNetworkService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly workspace?: ServiceWorkspaceBroker,
    @Optional() private readonly agent?: AgentWebSocketLifecycle,
  ) {}
  async get(
    nodeId: string,
    includeServices: boolean,
  ): Promise<NodeNetworkView> {
    const node = await this.prisma.node.findUnique({
      where: { id: nodeId },
      select: { id: true, name: true, connectionHost: true },
    });
    if (!node) throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
    const [pools, primary, reservations, services, addresses] =
      await Promise.all([
        this.prisma.nodePortPool.findMany({
          where: { nodeId },
          include: { exclusions: { select: { hostPort: true, state: true } } },
          orderBy: [{ protocol: 'asc' }, { startPort: 'asc' }],
        }),
        this.prisma.servicePortAllocation.findMany({
          where: { nodeId },
          include: {
            service: {
              select: { name: true, egg: { select: { name: true } } },
            },
          },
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
        this.prisma.nodeAddress.findMany({
          where: { nodeId },
          orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
          include: { _count: { select: addressCounts } },
        }),
      ]);
    return {
      nodeId,
      nodeName: node.name,
      connectionHost: node.connectionHost,
      pools: pools as NodeNetworkView['pools'],
      services,
      addresses: addresses.map(toNodeAddress),
      allocations: [
        ...primary.map((row) => ({
          addressId: row.addressId,
          bindIp: row.bindIp,
          id: includeServices
            ? `primary:${row.serviceId}`
            : `primary:${row.hostPort}`,
          port: row.hostPort,
          protocol: row.protocol as 'tcp' | 'udp',
          serviceId: includeServices ? row.serviceId : null,
          serviceName: includeServices ? row.service.name : null,
          label: includeServices
            ? (row.service.egg?.name ?? row.service.name)
            : '',
          published: false,
          primary: true,
        })),
        ...reservations.map((row) => ({
          addressId: row.addressId,
          bindIp: row.bindIp,
          id: row.id,
          port: row.hostPort,
          protocol: row.protocol as 'tcp' | 'udp',
          serviceId: includeServices ? row.serviceId : null,
          serviceName: includeServices ? row.service.name : null,
          label: includeServices ? row.label : '',
          published: false,
          primary: false,
        })),
      ],
    };
  }
  async host(actorId: number, nodeId: string, input: unknown) {
    const body = object(input, ['connectionHost']);
    const host = connectionHost(body.connectionHost);
    return this.prisma.$transaction(async (tx) => {
      await this.lockNode(tx, nodeId);
      const node = await tx.node.findUnique({
        where: { id: nodeId },
        select: { id: true },
      });
      if (!node) throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
      const address = await tx.nodeAddress.findFirst({
        where: { nodeId, isDefault: true },
      });
      if (address && !host)
        throw new ConflictException('NETWORK_ADDRESS_REQUIRED');
      if (address && address.host !== host) {
        const targets = await tx.servicePortAllocation.findMany({
          where: { addressId: address.id },
          select: { serviceId: true },
        });
        const ids = targets.map((row) => row.serviceId);
        await lockAddressDomains(tx, ids);
        if (ids.length)
          await tx.serviceDomain.updateMany({
            where: {
              serviceId: { in: ids },
              status: { in: ['ACTIVE', 'ERROR'] },
            },
            data: { status: 'PENDING', checkedAt: null },
          });
      }
      if (host) {
        if (address)
          await tx.nodeAddress.update({
            where: { id: address.id },
            data: { host },
          });
        else {
          const created = await tx.nodeAddress.create({
            data: { nodeId, name: 'Default', host, isDefault: true },
          });
          await adoptLegacyAddress(tx, nodeId, created.id);
        }
      }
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
      const address = await selectNodeAddress(tx, nodeId, data.addressId);
      const bindIp = address?.bindIp ?? WILDCARD_BIND;
      if (
        await tx.nodePortPool.count({
          where: {
            nodeId,
            bindIp,
            protocol: data.protocol,
            startPort: { lte: data.endPort },
            endPort: { gte: data.startPort },
          },
        })
      )
        throw new ConflictException('NETWORK_POOL_OVERLAP');
      if ((await tx.nodePortPool.count({ where: { nodeId } })) >= 100)
        throw new BadRequestException('NETWORK_POOL_LIMIT');
      const row = await tx.nodePortPool.create({
        data: { ...data, nodeId, addressId: address?.id ?? null, bindIp },
      });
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
        ...(pool.addressId
          ? { addressId: pool.addressId }
          : { bindIp: pool.bindIp ?? WILDCARD_BIND }),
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
    const body = object(input, [
      'serviceId',
      'port',
      'protocol',
      'label',
      'addressId',
    ]);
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
      const address = await selectNodeAddress(
        tx,
        nodeId,
        body.addressId === undefined
          ? undefined
          : networkAddressId(body.addressId),
      );
      const bindIp = address?.bindIp ?? WILDCARD_BIND;
      if (
        !(await tx.nodePortPool.count({
          where: {
            nodeId,
            protocol: transport,
            isEnabled: true,
            addressId: address?.id ?? null,
            bindIp,
            startPort: { lte: hostPort },
            endPort: { gte: hostPort },
            exclusions: { none: { hostPort } },
          },
        }))
      )
        throw new ConflictException('NETWORK_PORT_OUTSIDE_POOL');
      const where = {
        nodeId,
        hostPort,
        protocol: transport,
        ...bindingConflictWhere(bindIp),
      };
      if (
        (await tx.servicePortAllocation.count({ where })) ||
        (await tx.nodePortReservation.count({ where }))
      )
        throw new ConflictException('NETWORK_PORT_IN_USE');
      if ((await tx.nodePortReservation.count({ where: { serviceId } })) >= 20)
        throw new ConflictException('NETWORK_RESERVATION_LIMIT');
      const row = await tx.nodePortReservation.create({
        data: {
          nodeId,
          serviceId,
          hostPort,
          protocol: transport,
          label,
          addressId: address?.id ?? null,
          bindIp,
        },
      });
      await this.audit(tx, actorId, 'NODE_PORT_RESERVED', nodeId);
      return row;
    });
  }
  async release(actorId: number, nodeId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockNode(tx, nodeId);
      const reservation = await tx.nodePortReservation.findFirst({
        where: { id, nodeId },
        include: {
          service: { select: { egg: { select: { manifest: true } } } },
        },
      });
      const requirements = resolveEggNetwork(
        reservation?.service.egg?.manifest as unknown as
          | EggManifest
          | undefined,
      );
      if (
        reservation &&
        (reservation.label === 'valheim-query' ||
          requirements.ports
            .slice(1)
            .some((slot) => slot.name === reservation.label))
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
    if (ownerId !== undefined)
      await resolveServiceAccess(
        this.prisma,
        ownerId,
        serviceId,
        'service:network:view',
      );
    const service = await this.prisma.service.findFirst({
      where: {
        id: serviceId,
      },
      include: {
        node: { include: { domainEndpoint: true } },
        egg: true,
        portAllocation: { include: { address: true } },
        portReservations: true,
      },
    });
    if (!service) throw new NotFoundException('NETWORK_SERVICE_NOT_FOUND');
    const host =
      service.portAllocation?.address?.alias ??
      service.portAllocation?.address?.host ??
      service.node?.connectionHost ??
      service.node?.domainEndpoint?.hostname ??
      null;
    const requirements = resolveEggNetwork(
      service.egg?.manifest as unknown as EggManifest | undefined,
    );
    const bindings = networkBindings(
      requirements,
      service.portAllocation,
      service.portReservations,
      service.nodeId,
    );
    let runtime: Record<string, unknown> | undefined;
    if (
      service.installStatus === 'INSTALLED' &&
      service.nodeId &&
      service.userId &&
      this.agent
        ?.getNodeCapabilities(service.nodeId)
        .includes('service.network.inspect.v1')
    ) {
      try {
        runtime = await this.workspace?.network(service.userId, serviceId);
      } catch {
        /* Keep publication unknown when the agent cannot confirm it. */
      }
    }
    const publications = inspectPublication(bindings, runtime);
    const addresses = service.nodeId
      ? await this.prisma.nodeAddress.findMany({
          where: {
            nodeId: service.nodeId,
            ...(ownerId !== undefined
              ? { id: service.portAllocation?.addressId ?? '' }
              : {}),
            OR: [
              { isEnabled: true },
              { id: service.portAllocation?.addressId ?? '' },
            ],
          },
          orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            host: true,
            alias: true,
            isDefault: true,
            isEnabled: true,
          },
        })
      : [];
    if (ownerId !== undefined)
      await resolveServiceAccess(
        this.prisma,
        ownerId,
        serviceId,
        'service:network:view',
      );
    return {
      serviceId,
      addressId: service.portAllocation?.addressId ?? null,
      addresses: addresses.map(({ alias, ...address }) => ({
        ...address,
        host: alias ?? address.host,
      })),
      connectionHost: host,
      addressScope: host ? addressScope(host) : null,
      requirements,
      blockers: networkBlockers(
        requirements,
        host,
        service.portAllocation,
        service.portReservations,
        service.nodeId,
      ),
      editable:
        ownerId === undefined &&
        (['DRAFT', 'FAILED'].includes(service.installStatus) ||
          (service.installStatus === 'INSTALLED' &&
            runtime?.running === false &&
            !!service.nodeId &&
            !!this.agent
              ?.getNodeCapabilities(service.nodeId)
              .includes('service.network.v1'))),
      expectedUpdatedAt: service.updatedAt?.toISOString(),
      inspection:
        service.installStatus !== 'INSTALLED'
          ? 'not-installed'
          : runtime?.portsVerified === true
            ? 'confirmed'
            : 'unavailable',
      allocations: [
        ...(service.portAllocation &&
        service.portAllocation.nodeId === service.nodeId
          ? [
              {
                port: service.portAllocation.hostPort,
                protocol: service.portAllocation.protocol as 'tcp' | 'udp',
                label: requirements.ports[0]?.name ?? 'primary',
                primary: true,
                containerPort: requirements.ports[0]?.containerPort,
                publication:
                  service.installStatus !== 'INSTALLED'
                    ? ('RESERVED' as const)
                    : (publications[0]?.publication ?? ('UNKNOWN' as const)),
                published: publications[0]?.publication === 'CONFIRMED',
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
            primary: false,
            containerPort: publications.find((port) => port.name === row.label)
              ?.containerPort,
            publication:
              service.installStatus !== 'INSTALLED'
                ? ('RESERVED' as const)
                : (publications.find((port) => port.name === row.label)
                    ?.publication ?? ('UNKNOWN' as const)),
            published: publications.some(
              (port) =>
                port.name === row.label && port.publication === 'CONFIRMED',
            ),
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
