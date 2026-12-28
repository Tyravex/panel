import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CreateNodeDto } from '../dto/create-node.dto';
import { NodeTokenService } from '../node-token.service';

// Keep validation, row locks and audit writes inside the same operation transaction.
export async function createNode(
  prisma: PrismaService,
  tokenService: NodeTokenService,
  input: string | CreateNodeDto,
) {
  const body: CreateNodeDto =
    typeof input === 'string' ? { name: input } : input;

  const normalizedName = body.name?.trim();
  const regionId = body.regionId?.trim() || null;
  const locationId = body.locationId?.trim() || null;
  const manualAllocationEnabled = body.manualAllocationEnabled ?? true;
  const automaticAllocationEnabled = body.automaticAllocationEnabled ?? false;

  if (
    typeof manualAllocationEnabled !== 'boolean' ||
    typeof automaticAllocationEnabled !== 'boolean' ||
    (!manualAllocationEnabled && !automaticAllocationEnabled)
  ) {
    throw new BadRequestException(
      'At least one node allocation method must be enabled',
    );
  }

  if (!normalizedName || normalizedName.length > 100) {
    throw new BadRequestException(
      'Node name must contain between 1 and 100 characters',
    );
  }

  if (body.regionId !== undefined && !regionId) {
    throw new BadRequestException('Region ID cannot be empty');
  }

  if (body.locationId !== undefined && !locationId) {
    throw new BadRequestException('Location ID cannot be empty');
  }

  if (locationId && !regionId) {
    throw new BadRequestException(
      'Region is required when location is specified',
    );
  }

  const token = tokenService.generateToken();
  const tokenHash = tokenService.hashToken(token);

  try {
    const node = await prisma.$transaction(async (tx) => {
      if (regionId) {
        const region = await tx.region.findUnique({
          where: { id: regionId },
          select: { id: true },
        });

        if (!region) {
          throw new NotFoundException('Region not found');
        }
      }

      if (locationId) {
        // Serialize node assignment with Location region changes.
        await tx.$queryRaw`
            SELECT "id"
            FROM "Location"
            WHERE "id" = ${locationId}
            FOR UPDATE
          `;

        const location = await tx.location.findUnique({
          where: { id: locationId },
          select: { regionId: true },
        });

        if (!location) {
          throw new NotFoundException('Location not found');
        }

        if (location.regionId !== regionId) {
          throw new BadRequestException(
            'Location does not belong to selected region',
          );
        }
      }

      return tx.node.create({
        data: {
          name: normalizedName,
          tokenHash,
          regionId,
          locationId,
          manualAllocationEnabled,
          automaticAllocationEnabled,
        },
        select: {
          id: true,
          name: true,
          status: true,
          manualAllocationEnabled: true,
          automaticAllocationEnabled: true,
          regionId: true,
          locationId: true,
          createdAt: true,
        },
      });
    });

    return {
      ...node,
      token,
    };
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
