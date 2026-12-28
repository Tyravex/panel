import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { UpdateNodeDto } from '../dto/update-node.dto';

// Keep validation, row locks and audit writes inside the same operation transaction.
export async function updateNode(
  prisma: PrismaService,
  nodeId: string,
  body: UpdateNodeDto,
  actorId: number,
) {
  if (!nodeId?.trim()) {
    throw new BadRequestException('Node ID is required');
  }

  if (
    body.name === undefined &&
    body.regionId === undefined &&
    body.locationId === undefined &&
    body.manualAllocationEnabled === undefined &&
    body.automaticAllocationEnabled === undefined
  ) {
    throw new BadRequestException('No fields to update');
  }

  const name = body.name === undefined ? undefined : body.name?.trim();

  const regionId =
    body.regionId === undefined
      ? undefined
      : body.regionId === null
        ? null
        : body.regionId.trim();

  const locationId =
    body.locationId === undefined
      ? undefined
      : body.locationId === null
        ? null
        : body.locationId.trim();

  if (
    (body.manualAllocationEnabled !== undefined &&
      typeof body.manualAllocationEnabled !== 'boolean') ||
    (body.automaticAllocationEnabled !== undefined &&
      typeof body.automaticAllocationEnabled !== 'boolean')
  ) {
    throw new BadRequestException('Invalid node allocation settings');
  }

  if (name !== undefined && (!name || name.length > 100)) {
    throw new BadRequestException('Invalid node name');
  }

  if (regionId === '' || locationId === '') {
    throw new BadRequestException('Region and location IDs cannot be empty');
  }

  try {
    return await prisma.$transaction(async (tx) => {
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
          regionId: true,
          locationId: true,
          manualAllocationEnabled: true,
          automaticAllocationEnabled: true,
        },
      });

      if (!existing) {
        throw new NotFoundException('Node not found');
      }

      const nextRegionId =
        regionId === undefined ? existing.regionId : regionId;

      const nextLocationId =
        locationId === undefined ? existing.locationId : locationId;

      const nextManualAllocationEnabled =
        body.manualAllocationEnabled ?? existing.manualAllocationEnabled;

      const nextAutomaticAllocationEnabled =
        body.automaticAllocationEnabled ?? existing.automaticAllocationEnabled;

      if (!nextManualAllocationEnabled && !nextAutomaticAllocationEnabled) {
        throw new BadRequestException(
          'At least one node allocation method must be enabled',
        );
      }

      if (nextLocationId && !nextRegionId) {
        throw new BadRequestException(
          'Region is required when location is specified',
        );
      }

      if (nextRegionId) {
        const region = await tx.region.findUnique({
          where: { id: nextRegionId },
          select: { id: true },
        });

        if (!region) {
          throw new NotFoundException('Region not found');
        }
      }

      if (nextLocationId) {
        // Serialize node assignment with Location region changes.
        await tx.$queryRaw`
            SELECT "id"
            FROM "Location"
            WHERE "id" = ${nextLocationId}
            FOR UPDATE
          `;

        const location = await tx.location.findUnique({
          where: { id: nextLocationId },
          select: { regionId: true },
        });

        if (!location) {
          throw new NotFoundException('Location not found');
        }

        if (location.regionId !== nextRegionId) {
          throw new BadRequestException(
            'Location does not belong to selected region',
          );
        }
      }

      const data: {
        name?: string;
        regionId?: string | null;
        locationId?: string | null;
        manualAllocationEnabled?: boolean;
        automaticAllocationEnabled?: boolean;
      } = {};

      if (name !== undefined && name !== existing.name) {
        data.name = name;
      }

      if (regionId !== undefined && regionId !== existing.regionId) {
        data.regionId = regionId;
      }

      if (locationId !== undefined && locationId !== existing.locationId) {
        data.locationId = locationId;
      }

      if (
        body.manualAllocationEnabled !== undefined &&
        body.manualAllocationEnabled !== existing.manualAllocationEnabled
      ) {
        data.manualAllocationEnabled = body.manualAllocationEnabled;
      }

      if (
        body.automaticAllocationEnabled !== undefined &&
        body.automaticAllocationEnabled !== existing.automaticAllocationEnabled
      ) {
        data.automaticAllocationEnabled = body.automaticAllocationEnabled;
      }

      if (Object.keys(data).length === 0) {
        return tx.node.findUnique({
          where: { id: nodeId },
          select: {
            id: true,
            name: true,
            status: true,
            manualAllocationEnabled: true,
            automaticAllocationEnabled: true,
            regionId: true,
            locationId: true,
            lastSeenAt: true,
            createdAt: true,
            updatedAt: true,
          },
        });
      }

      const updated = await tx.node.update({
        where: { id: nodeId },
        data,
        select: {
          id: true,
          name: true,
          status: true,
          manualAllocationEnabled: true,
          automaticAllocationEnabled: true,
          regionId: true,
          locationId: true,
          lastSeenAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'NODE_UPDATED',
          targetType: 'NODE',
          targetId: nodeId,
          metadata: {
            before: {
              name: existing.name,
              regionId: existing.regionId,
              locationId: existing.locationId,
              manualAllocationEnabled: existing.manualAllocationEnabled,
              automaticAllocationEnabled: existing.automaticAllocationEnabled,
            },
            after: {
              name: updated.name,
              regionId: updated.regionId,
              locationId: updated.locationId,
              manualAllocationEnabled: updated.manualAllocationEnabled,
              automaticAllocationEnabled: updated.automaticAllocationEnabled,
            },
          },
        },
      });

      return updated;
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw new ConflictException(
        'Concurrent node operation conflict. Please retry.',
      );
    }

    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2003'
    ) {
      throw new BadRequestException(
        'Region or location is no longer available',
      );
    }

    throw error;
  }
}
