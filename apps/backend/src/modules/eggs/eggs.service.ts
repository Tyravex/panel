import { EggArtworkImportService } from '@/modules/artwork/eggs/egg-artwork-import.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  createCustomEgg,
  listMyEggs,
} from './administration/custom-egg-operations';
import { importEgg } from './administration/egg-import';
import {
  createRepository,
  listRepositories,
  renameRepository,
  setRepositoryStatus,
  type RepositoryStatus,
} from './administration/egg-repository-operations';
import { adaptRepositoryEgg } from './catalog/egg-repository.adapter';
import { EggServiceUpdateService } from './catalog/egg-service-update.service';
import { CreateEggRepositoryDto } from './dto/create-egg-repository.dto';
import { validateEggManifest } from './egg-manifest.validator';

@Injectable()
export class EggsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly artwork?: EggArtworkImportService,
    @Optional() private readonly serviceUpdates?: EggServiceUpdateService,
  ) {}

  validateManifest(manifest: unknown) {
    const normalized = adaptRepositoryEgg(manifest);
    const parsed = validateEggManifest(normalized);
    return {
      key: parsed.key,
      version: parsed.version,
      name: parsed.name,
      manifest: normalized,
    };
  }

  async getManifest(id: string) {
    const egg = await this.prisma.egg.findUnique({
      where: { id },
      include: {
        _count: { select: { services: true } },
        repository: {
          select: { id: true, name: true, status: true, archivedAt: true },
        },
      },
    });
    if (!egg) throw new NotFoundException('Egg not found');
    return egg;
  }

  async createVersion(actorId: number, id: string, manifest: unknown) {
    const original = await this.getManifest(id);
    const parsed = validateEggManifest(manifest);
    if (parsed.key !== original.key || parsed.version === original.version)
      throw new BadRequestException(
        'Keep the Egg key and choose a new version',
      );
    // Existing manifests are immutable, including definitions used by services.
    return this.importEgg(
      actorId,
      original.repositoryId,
      manifest,
      original.sourceType === 'CUSTOM' && original.ownerId !== null
        ? { sourceType: 'CUSTOM', ownerId: original.ownerId }
        : undefined,
      original.isEnabled,
    );
  }

  async renameRepository(actorId: number, id: string, name: string) {
    return renameRepository(this.prisma, actorId, id, name);
  }

  async listRepositories() {
    return listRepositories(this.prisma);
  }

  async listEggs(repositoryId: string) {
    const repository = await this.prisma.eggRepository.findUnique({
      where: { id: repositoryId },
      select: { id: true },
    });
    if (!repository) throw new NotFoundException('Egg repository not found');
    return this.prisma.egg.findMany({
      where: { repositoryId },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        version: true,
        isEnabled: true,
        repositoryId: true,
        sourceType: true,
        approvalStatus: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { services: true } },
      },
      orderBy: [{ key: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createRepository(actorId: number, dto: CreateEggRepositoryDto) {
    return createRepository(this.prisma, actorId, dto);
  }

  async importEgg(
    actorId: number,
    repositoryId: string,
    rawManifest: unknown,
    origin?: { sourceType: 'CUSTOM'; ownerId: number },
    enabled = false,
  ) {
    return importEgg(
      this.prisma,
      this.artwork,
      actorId,
      repositoryId,
      rawManifest,
      origin,
      enabled,
    );
  }

  async createCustomEgg(ownerId: number, rawManifest: unknown) {
    return createCustomEgg(this.prisma, ownerId, rawManifest);
  }

  async listMyEggs(ownerId: number) {
    return listMyEggs(this.prisma, ownerId);
  }

  async setRepositoryStatus(
    actorId: number,
    repositoryId: string,
    status: RepositoryStatus,
  ) {
    return setRepositoryStatus(this.prisma, actorId, repositoryId, status);
  }

  async setEggStatus(actorId: number, eggId: string, isEnabled: boolean) {
    const result = await this.prisma.$transaction(async (tx) => {
      const eggReference = await tx.egg.findUnique({
        where: { id: eggId },
        select: { repositoryId: true },
      });
      if (!eggReference) throw new NotFoundException('Egg not found');
      // Serialize activation with repository status changes.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "EggRepository"
        WHERE "id" = ${eggReference.repositoryId} FOR UPDATE
      `;
      if (locked.length === 0)
        throw new NotFoundException('Egg repository not found');
      const egg = await tx.egg.findUnique({
        where: { id: eggId },
        select: {
          id: true,
          key: true,
          version: true,
          isEnabled: true,
          approvalStatus: true,
          updatedAt: true,
          repository: { select: { status: true } },
        },
      });
      if (!egg) throw new NotFoundException('Egg not found');
      if (isEnabled) {
        if (egg.repository.status !== 'ENABLED') {
          throw new ConflictException('Enable the egg repository first');
        }
      }
      if (egg.isEnabled === isEnabled) {
        return {
          id: egg.id,
          key: egg.key,
          version: egg.version,
          isEnabled: egg.isEnabled,
          updatedAt: egg.updatedAt,
        };
      }
      const updated = await tx.egg.update({
        where: { id: eggId },
        data: { isEnabled },
        select: {
          id: true,
          key: true,
          version: true,
          isEnabled: true,
          updatedAt: true,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'EGG_STATUS_CHANGED',
          targetType: 'EGG',
          targetId: eggId,
          metadata: { previousIsEnabled: egg.isEnabled, isEnabled },
        },
      });
      return updated;
    });
    // Explicit activation is the boundary for compatible assignment updates.
    if (isEnabled && this.serviceUpdates)
      await this.serviceUpdates.applyEnabled(actorId, eggId);
    return result;
  }
  async remove(actorId: number, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const reference = await tx.egg.findUnique({
        where: { id },
        select: { repositoryId: true },
      });
      if (!reference) throw new NotFoundException('Egg not found');
      await tx.$queryRaw`SELECT "id" FROM "EggRepository" WHERE "id" = ${reference.repositoryId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "Egg" WHERE "id" = ${id} FOR UPDATE`;
      if (await tx.service.count({ where: { eggId: id } }))
        throw new ConflictException('EGG_IN_USE');
      const egg = await tx.egg.delete({ where: { id } });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'EGG_REMOVED',
          targetType: 'EGG',
          targetId: id,
          metadata: { name: egg.name, key: egg.key, version: egg.version },
        },
      });
      return { removed: true };
    });
  }

  async listLibraryEggs(options: {
    query?: string;
    page?: string;
    pageSize?: string;
  }) {
    const parsePositiveInteger = (
      value: string | undefined,
      fallback: number,
      max: number,
    ): number => {
      if (value === undefined) return fallback;
      if (!/^[1-9]\d*$/.test(value)) {
        throw new BadRequestException('Invalid pagination parameter');
      }
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed) || parsed > max) {
        throw new BadRequestException('Pagination parameter out of range');
      }
      return parsed;
    };
    const page = parsePositiveInteger(options.page, 1, 1_000_000);
    const pageSize = parsePositiveInteger(options.pageSize, 20, 100);
    if (
      options.query !== undefined &&
      (typeof options.query !== 'string' || options.query.length > 100)
    ) {
      throw new BadRequestException('Invalid search query');
    }
    const query = options.query?.trim();
    const where: Prisma.EggWhereInput = query
      ? {
          OR: [
            { key: { contains: query, mode: 'insensitive' } },
            { name: { contains: query, mode: 'insensitive' } },
            { description: { contains: query, mode: 'insensitive' } },
          ],
        }
      : {};
    const [total, items] = await this.prisma.$transaction([
      this.prisma.egg.count({ where }),
      this.prisma.egg.findMany({
        where,
        select: {
          id: true,
          key: true,
          name: true,
          description: true,
          version: true,
          isEnabled: true,
          repositoryId: true,
          sourceType: true,
          approvalStatus: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const totalPages = Math.ceil(total / pageSize);
    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && totalPages > 0,
      },
    };
  }

  async getLibraryEgg(id: string) {
    const egg = await this.prisma.egg.findUnique({
      where: { id },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        version: true,
        isEnabled: true,
        repositoryId: true,
        sourceType: true,
        approvalStatus: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!egg) throw new NotFoundException('Egg not found');
    return egg;
  }

  async getLibraryStats() {
    const [total, enabled] = await Promise.all([
      this.prisma.egg.count(),
      this.prisma.egg.count({ where: { isEnabled: true } }),
    ]);
    return { total, enabled, disabled: total - enabled };
  }
}
