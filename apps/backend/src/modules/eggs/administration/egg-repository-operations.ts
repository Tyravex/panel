import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { normalizeEggRepositoryUrl } from '../catalog/egg-source';
import { CreateEggRepositoryDto } from '../dto/create-egg-repository.dto';
export type RepositoryStatus = 'ENABLED' | 'DISABLED';
// Keep validation, row locks and audit writes inside the same operation transaction.
export async function renameRepository(
  prisma: PrismaService,
  actorId: number,
  id: string,
  name: string,
) {
  if (!name?.trim() || name.trim().length > 100)
    throw new BadRequestException('Invalid repository name');
  return prisma.$transaction(async (tx) => {
    const repository = await tx.eggRepository.findUnique({ where: { id } });
    if (!repository) throw new NotFoundException('Repository not found');
    const updated = await tx.eggRepository.update({
      where: { id },
      data: { name: name.trim() },
    });
    await tx.adminAuditLog.create({
      data: {
        actorId,
        action: 'EGG_REPOSITORY_UPDATED',
        targetType: 'EGG_REPOSITORY',
        targetId: id,
        metadata: { name: name.trim() },
      },
    });
    return updated;
  });
}

export async function listRepositories(prisma: PrismaService) {
  return prisma.eggRepository.findMany({
    where: { archivedAt: null },
    select: {
      id: true,
      name: true,
      url: true,
      isOfficial: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { eggs: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createRepository(
  prisma: PrismaService,
  actorId: number,
  dto: CreateEggRepositoryDto,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const repository = await tx.eggRepository.create({
        data: {
          name: dto.name,
          url: normalizeEggRepositoryUrl(dto.url),
          isOfficial: false,
          status: 'DISABLED',
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'EGG_REPOSITORY_CREATED',
          targetType: 'EGG_REPOSITORY',
          targetId: repository.id,
          metadata: { name: repository.name },
        },
      });
      return repository;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Egg repository already exists');
    }
    throw error;
  }
}

export async function setRepositoryStatus(
  prisma: PrismaService,
  actorId: number,
  repositoryId: string,
  status: RepositoryStatus,
) {
  return prisma.$transaction(async (tx) => {
    // Serialize repository and Egg status changes.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "EggRepository" WHERE "id" = ${repositoryId} FOR UPDATE
      `;
    if (locked.length === 0)
      throw new NotFoundException('Egg repository not found');
    const repository = await tx.eggRepository.findUnique({
      where: { id: repositoryId },
      select: {
        id: true,
        name: true,
        status: true,
        updatedAt: true,
        archivedAt: true,
      },
    });
    if (!repository) throw new NotFoundException('Egg repository not found');
    if (repository.archivedAt)
      throw new ConflictException('Archived repositories cannot be enabled');
    if (repository.status === status) return repository;
    const updated = await tx.eggRepository.update({
      where: { id: repositoryId },
      data: { status },
      select: { id: true, name: true, status: true, updatedAt: true },
    });
    await tx.adminAuditLog.create({
      data: {
        actorId,
        action: 'EGG_REPOSITORY_STATUS_CHANGED',
        targetType: 'EGG_REPOSITORY',
        targetId: repositoryId,
        metadata: { previousStatus: repository.status, status },
      },
    });
    return updated;
  });
}
