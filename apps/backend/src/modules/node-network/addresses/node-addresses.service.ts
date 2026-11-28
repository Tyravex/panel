import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { NodeAddressView } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { addressInput } from './address-policy';
import { adoptLegacyAddress } from './adopt-legacy-address';
import { lockAddressDomains } from './address-domain-lock';

export const addressCounts = {
  pools: true,
  allocations: true,
  reservations: true,
} as const;
export function toNodeAddress(
  row: Prisma.NodeAddressGetPayload<{
    include: { _count: { select: typeof addressCounts } };
  }>,
): NodeAddressView {
  return {
    id: row.id,
    nodeId: row.nodeId,
    name: row.name,
    host: row.host,
    alias: row.alias,
    bindIp: row.bindIp,
    ipv4: row.ipv4,
    ipv6: row.ipv6,
    isEnabled: row.isEnabled,
    isDefault: row.isDefault,
    ...row._count,
  };
}

@Injectable()
export class NodeAddressesService {
  constructor(private readonly prisma: PrismaService) {}
  async list(nodeId: string): Promise<NodeAddressView[]> {
    if (!(await this.prisma.node.count({ where: { id: nodeId } })))
      throw new NotFoundException('NETWORK_NODE_NOT_FOUND');
    return (
      await this.prisma.nodeAddress.findMany({
        where: { nodeId },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }, { id: 'asc' }],
        include: { _count: { select: addressCounts } },
      })
    ).map(toNodeAddress);
  }
  async save(actorId: number, nodeId: string, input: unknown, id?: string) {
    const data = addressInput(input);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, nodeId);
        if (!id && (await tx.nodeAddress.count({ where: { nodeId } })) >= 100)
          throw new ConflictException('NETWORK_ADDRESS_LIMIT');
        const previous = id
          ? await tx.nodeAddress.findFirst({
              where: { id, nodeId },
              include: { _count: { select: addressCounts } },
            })
          : null;
        if (id && !previous)
          throw new NotFoundException('NETWORK_ADDRESS_NOT_FOUND');
        if (
          await tx.nodeAddress.count({
            where: {
              nodeId,
              host: data.host,
              ...(id ? { id: { not: id } } : {}),
            },
          })
        )
          throw new ConflictException('NETWORK_ADDRESS_DUPLICATE');
        if (
          previous &&
          previous.bindIp !== data.bindIp &&
          Object.values(previous._count).some(Boolean)
        )
          throw new ConflictException('NETWORK_ADDRESS_IN_USE');
        const targetServices =
          previous &&
          (previous.host !== data.host ||
            previous.alias !== data.alias ||
            previous.ipv4 !== data.ipv4 ||
            previous.ipv6 !== data.ipv6)
            ? await tx.servicePortAllocation.findMany({
                where: { addressId: id },
                select: { serviceId: true },
              })
            : [];
        await lockAddressDomains(
          tx,
          targetServices.map((row) => row.serviceId),
        );
        if (data.isDefault)
          await tx.nodeAddress.updateMany({
            where: { nodeId, isDefault: true },
            data: { isDefault: false },
          });
        const row = id
          ? await tx.nodeAddress.update({ where: { id }, data })
          : await tx.nodeAddress.create({ data: { nodeId, ...data } });
        if (row.isDefault)
          await tx.node.update({
            where: { id: nodeId },
            data: { connectionHost: row.alias ?? row.host },
          });
        if (!id && row.isDefault && row.bindIp === '0.0.0.0')
          await adoptLegacyAddress(tx, nodeId, row.id);
        if (targetServices.length)
          await tx.serviceDomain.updateMany({
            where: {
              serviceId: {
                in: targetServices.map((service) => service.serviceId),
              },
              status: { in: ['ACTIVE', 'ERROR'] },
            },
            data: { status: 'PENDING', checkedAt: null },
          });
        await this.audit(
          tx,
          actorId,
          id ? 'NODE_ADDRESS_UPDATED' : 'NODE_ADDRESS_ADDED',
          nodeId,
          row.id,
        );
        return { id: row.id };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('NETWORK_ADDRESS_DUPLICATE');
      throw error;
    }
  }
  async remove(actorId: number, nodeId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, nodeId);
      const address = await tx.nodeAddress.findFirst({
        where: { id, nodeId },
        include: { _count: { select: addressCounts } },
      });
      if (!address) throw new NotFoundException('NETWORK_ADDRESS_NOT_FOUND');
      if (Object.values(address._count).some(Boolean))
        throw new ConflictException('NETWORK_ADDRESS_IN_USE');
      await tx.nodeAddress.delete({ where: { id } });
      if (address.isDefault)
        await tx.node.update({
          where: { id: nodeId },
          data: { connectionHost: null },
        });
      await this.audit(tx, actorId, 'NODE_ADDRESS_REMOVED', nodeId, id);
      return { removed: true };
    });
  }
  private async lock(tx: Prisma.TransactionClient, nodeId: string) {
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
    nodeId: string,
    addressId: string,
  ) {
    return tx.adminAuditLog.create({
      data: {
        actorId,
        action,
        targetType: 'NODE',
        targetId: nodeId,
        metadata: { addressId },
      },
    });
  }
}
