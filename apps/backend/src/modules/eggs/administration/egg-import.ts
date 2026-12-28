import { EggArtworkImportService } from '@/modules/artwork/eggs/egg-artwork-import.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import { validateEggManifest } from '../egg-manifest.validator';

// Keep validation, row locks and audit writes inside the same operation transaction.
export async function importEgg(
  prisma: PrismaService,
  artwork: EggArtworkImportService | undefined,
  actorId: number,
  repositoryId: string,
  rawManifest: unknown,
  origin?: { sourceType: 'CUSTOM'; ownerId: number },
  enabled = false,
) {
  const parsed = validateEggManifest(adaptRepositoryEgg(rawManifest));
  try {
    const imported = await prisma.$transaction(async (tx) => {
      const repository = await tx.eggRepository.findUnique({
        where: { id: repositoryId },
        select: { id: true, url: true, status: true, archivedAt: true },
      });
      if (!repository) throw new NotFoundException('Egg repository not found');
      if (enabled && (repository.status !== 'ENABLED' || repository.archivedAt))
        throw new ConflictException('Enable the egg repository first');
      if (repository.url?.startsWith('tyravex-custom:') && !origin)
        throw new BadRequestException(
          'Use a catalog repository for administrative imports',
        );

      // Administrative file imports are community definitions.
      // Repository metadata cannot independently grant official provenance.
      const egg = await tx.egg.create({
        data: {
          repositoryId,
          key: parsed.key,
          name: parsed.name,
          description: parsed.description,
          version: parsed.version,
          manifest: parsed.manifest,
          sourceType: origin?.sourceType ?? 'COMMUNITY',
          approvalStatus: 'PENDING',
          approvedAt: null,
          ownerId: origin?.ownerId ?? null,
          isEnabled: enabled,
        },
        select: {
          id: true,
          key: true,
          name: true,
          version: true,
          repositoryId: true,
          sourceType: true,
          approvalStatus: true,
          isEnabled: true,
          createdAt: true,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'EGG_IMPORTED',
          targetType: 'EGG',
          targetId: egg.id,
          metadata: {
            repositoryId,
            key: egg.key,
            version: egg.version,
            sourceType: egg.sourceType,
          },
        },
      });
      return egg;
    });
    await artwork?.tryImport(imported.id, actorId);
    return imported;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'This egg version already exists in the repository',
      );
    }
    throw error;
  }
}
