import { PrismaService } from '@/prisma/prisma.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { validateEggManifest } from '../egg-manifest.validator';

// Keep validation, row locks and audit writes inside the same operation transaction.
export async function createCustomEgg(
  prisma: PrismaService,
  ownerId: number,
  rawManifest: unknown,
) {
  // Only the authenticated user ID is accepted; never trust owner metadata
  // from a submitted manifest or request body.
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
    throw new BadRequestException('Invalid authenticated user');
  }

  const parsed = validateEggManifest(rawManifest);
  const repositoryUrl = `tyravex-custom://user/${ownerId}`;

  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize creation of the per-user virtual repository. This also
      // ensures that the existing (repositoryId, key, version) uniqueness
      // constraint prevents duplicate uploads by the same owner.
      await tx.$queryRaw`
                    SELECT 1 AS acquired
                    FROM pg_advisory_xact_lock(67421, ${ownerId})
                `;

      let repository = await tx.eggRepository.findFirst({
        where: { url: repositoryUrl, isOfficial: false },
        select: { id: true },
      });

      if (!repository) {
        repository = await tx.eggRepository.create({
          data: {
            name: `Custom Eggs - user ${ownerId}`,
            // Internal scheme: this is NOT a remote repository URL.
            url: repositoryUrl,
            isOfficial: false,
            // Repository and Egg availability are managed separately.
            status: 'ENABLED',
          },
          select: { id: true },
        });
      }

      const egg = await tx.egg.create({
        data: {
          repositoryId: repository.id,
          key: parsed.key,
          name: parsed.name,
          description: parsed.description,
          version: parsed.version,
          manifest: parsed.manifest,
          sourceType: 'CUSTOM',
          ownerId,
          approvalStatus: 'PENDING',
          approvedAt: null,
          isEnabled: false,
        },
        select: {
          id: true,
          key: true,
          name: true,
          description: true,
          version: true,
          repositoryId: true,
          sourceType: true,
          approvalStatus: true,
          ownerId: true,
          isEnabled: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          actorId: ownerId,
          action: 'EGG_CUSTOM_SUBMITTED',
          targetType: 'EGG',
          targetId: egg.id,
          metadata: {
            repositoryId: repository.id,
            key: egg.key,
            version: egg.version,
            sourceType: 'CUSTOM',
          },
        },
      });

      return egg;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'This custom Egg version has already been submitted',
      );
    }
    throw error;
  }
}

export async function listMyEggs(prisma: PrismaService, ownerId: number) {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
    throw new BadRequestException('Invalid authenticated user');
  }

  return prisma.egg.findMany({
    where: { ownerId, sourceType: 'CUSTOM' },
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      version: true,
      repositoryId: true,
      sourceType: true,
      approvalStatus: true,
      ownerId: true,
      isEnabled: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}
