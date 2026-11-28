import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { object } from '@/modules/domains/policy/domain-validation';
import { port } from '../network-validation';
import { bindingConflictWhere } from '../addresses/address-policy';

@Injectable()
export class NodePortStateService {
  constructor(private readonly prisma: PrismaService) {}

  async change(
    actorId: number,
    nodeId: string,
    poolId: string,
    rawPort: string,
    input: unknown,
  ) {
    const body = object(input, ['state']);
    const state = body.state;
    if (
      typeof state !== 'string' ||
      !['ENABLED', 'DISABLED', 'REMOVED'].includes(state) ||
      !/^\d+$/.test(rawPort)
    )
      throw new BadRequestException('NETWORK_INVALID_INPUT');
    const hostPort = port(Number(rawPort));
    return this.prisma.$transaction(async (tx) => {
      // Allocation writers hold the same node lock, so removal cannot race a claim.
      await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id" = ${nodeId} FOR UPDATE`;
      const pool = await tx.nodePortPool.findFirst({
        where: { id: poolId, nodeId },
      });
      if (!pool) throw new NotFoundException('NETWORK_POOL_NOT_FOUND');
      if (hostPort < pool.startPort || hostPort > pool.endPort)
        throw new BadRequestException('NETWORK_PORT_OUTSIDE_POOL');
      if (state === 'REMOVED') {
        const where = {
          nodeId,
          protocol: pool.protocol,
          hostPort,
          ...bindingConflictWhere(pool.bindIp),
        };
        if (
          (await tx.servicePortAllocation.count({ where })) ||
          (await tx.nodePortReservation.count({ where }))
        )
          throw new ConflictException('NETWORK_PORT_IN_USE');
      }
      const existing = await tx.nodePortExclusion.findUnique({
        where: { poolId_hostPort: { poolId, hostPort } },
      });
      const previous = existing?.state ?? 'ENABLED';
      if (previous === state) return { state };
      if (state === 'ENABLED')
        await tx.nodePortExclusion.deleteMany({ where: { poolId, hostPort } });
      else
        await tx.nodePortExclusion.upsert({
          where: { poolId_hostPort: { poolId, hostPort } },
          create: { poolId, hostPort, state },
          update: { state },
        });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action:
            state === 'ENABLED'
              ? 'NODE_PORT_ENABLED'
              : state === 'DISABLED'
                ? 'NODE_PORT_DISABLED'
                : 'NODE_PORT_REMOVED',
          targetType: 'NODE',
          targetId: nodeId,
          metadata: {
            poolId,
            port: hostPort,
            protocol: pool.protocol,
            previous: { state: previous },
            next: { state },
          },
        },
      });
      return { state };
    });
  }
}
