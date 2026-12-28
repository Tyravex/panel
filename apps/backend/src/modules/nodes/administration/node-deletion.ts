import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

// Keep validation, row locks and audit writes inside the same operation transaction.
export async function deleteNode(
  prisma: PrismaService,
  nodeId: string,
  actorId: number,
) {
  if (typeof nodeId !== 'string' || !nodeId.trim()) {
    throw new BadRequestException('Node ID is required');
  }

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize updates/deletes for this Node.
      await tx.$queryRaw`
          SELECT "id"
          FROM "Node"
          WHERE "id" = ${nodeId}
          FOR UPDATE
        `;

      const existing = await tx.node.findUnique({
        where: { id: nodeId },
        select: {
          id: true,
          name: true,
          status: true,
          regionId: true,
          locationId: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Node not found');
      }

      const assignedServices = await tx.service.count({
        where: { nodeId },
      });

      if (assignedServices > 0) {
        throw new ConflictException(
          'Cannot delete node with assigned services',
        );
      }

      // AgentCommand.nodeId is not a Prisma relation.
      // Preserve command history instead of orphaning it.
      const commandHistory = await tx.agentCommand.count({
        where: { nodeId },
      });

      if (commandHistory > 0) {
        throw new ConflictException(
          'Cannot delete node with Agent command history',
        );
      }

      await tx.node.delete({
        where: { id: nodeId },
      });

      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'NODE_DELETED',
          targetType: 'NODE',
          targetId: nodeId,
          metadata: {
            name: existing.name,
            status: existing.status,
            regionId: existing.regionId,
            locationId: existing.locationId,
          },
        },
      });

      return { success: true };
    });
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      if (error.code === 'P2003') {
        throw new ConflictException(
          'Cannot delete node with assigned dependencies',
        );
      }

      if (error.code === 'P2025') {
        throw new NotFoundException('Node not found');
      }

      if (error.code === 'P2034') {
        throw new ConflictException(
          'Concurrent node operation conflict. Please retry.',
        );
      }
    }

    throw error;
  }
}
