import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { ArtworkStore } from './artwork.store';

import {
  artworkTargetKey,
  artworkMatchesTargets,
  artworkQueryTargets,
  sourceArtworkTargetKey,
  serviceArtworkTargets,
  resolveServiceArtwork,
} from './artwork-resolution';
export { artworkTargetKey } from './artwork-resolution';

@Injectable()
export class ArtworkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: ArtworkStore,
  ) {}
  async library() {
    const [assets, choices, categories, eggs, services] = await Promise.all([
      this.prisma.artworkAsset.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.artworkChoice.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.serviceCategory.findMany({
        select: { id: true, name: true, key: true },
      }),
      this.prisma.egg.findMany({
        select: {
          id: true,
          key: true,
          name: true,
          version: true,
          provenance: true,
          repositoryId: true,
          manifest: true,
          repository: { select: { name: true } },
        },
      }),
      this.prisma.service.findMany({
        select: {
          id: true,
          name: true,
          categoryId: true,
          eggId: true,
          artworkChoiceId: true,
          eggConfiguration: { select: { profileId: true } },
        },
      }),
    ]);
    return {
      assets,
      choices,
      categories,
      eggs: eggs.map(({ manifest, repository, provenance, ...egg }) => ({
        ...egg,
        repositoryName: repository.name,
        categoryKey: (manifest as { category?: string } | null)?.category,
        defaultProfile:
          (manifest as { catalog?: { defaultProfile?: string } } | null)
            ?.catalog?.defaultProfile ?? null,
        profiles: this.profiles(manifest),
        artwork: this.repositoryArtwork(manifest, egg, provenance),
      })),
      services: services.map(({ eggConfiguration, ...service }) => ({
        ...service,
        profileId: eggConfiguration?.profileId ?? null,
      })),
    };
  }
  private repositoryArtwork(
    manifest: unknown,
    egg: { repositoryId: string; key: string; version: string },
    provenance: unknown,
  ) {
    const value = manifest as {
      artwork?: unknown;
      catalog?: { profiles?: { id: string; artwork?: unknown }[] };
    } | null;
    const key = (profileId?: string) =>
      sourceArtworkTargetKey(egg.repositoryId, egg.key, egg.version, profileId);
    return {
      targetKeys: [
        ...(value?.artwork ? [key()] : []),
        ...(value?.catalog?.profiles ?? [])
          .filter((profile) => !!profile.artwork)
          .map((profile) => key(profile.id)),
      ],
      canImport:
        typeof (provenance as { commit?: unknown } | null)?.commit === 'string',
    };
  }
  private profiles(manifest: unknown): Array<{ id: string; name: string }> {
    const value = manifest as {
      catalog?: { profiles?: Array<{ id: string; name: string }> };
    };
    return (value?.catalog?.profiles ?? [])
      .filter((item) => typeof item.id === 'string')
      .map((item) => ({ id: item.id, name: item.name ?? item.id }));
  }
  async upload(name: string, input: Buffer) {
    if (!name?.trim() || name.length > 100)
      throw new BadRequestException('INVALID_ARTWORK_NAME');
    const { data, ...metadata } = await this.store.normalize(input);
    await this.store.put(metadata.sha256, data);
    return this.prisma.artworkAsset.upsert({
      where: { sha256: metadata.sha256 },
      create: { name: name.trim(), ...metadata },
      update: {},
    });
  }
  async removeAsset(id: string, actorId: number) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const asset = await tx.artworkAsset.findUnique({ where: { id } });
        if (!asset) throw new NotFoundException('ARTWORK_ASSET_NOT_FOUND');
        if (
          await tx.artworkChoice.count({
            where: { OR: [{ bannerAssetId: id }, { iconAssetId: id }] },
          })
        )
          throw new ConflictException('ARTWORK_ASSET_IN_USE');
        // Keep content-addressed bytes on disk. Concurrent uploads may reuse the same hash.
        await tx.artworkAsset.delete({ where: { id } });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'ARTWORK_ASSET_REMOVED',
            targetType: 'ARTWORK_ASSET',
            targetId: id,
            metadata: { name: asset.name },
          },
        });
        return { removed: true };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw new ConflictException('ARTWORK_ASSET_IN_USE');
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('ARTWORK_ASSET_NOT_FOUND');
      throw error;
    }
  }
  async removeChoice(id: string, actorId: number) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const choice = await tx.artworkChoice.delete({ where: { id } });
        // The Service foreign key uses ON DELETE SET NULL, restoring inherited artwork.
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'ARTWORK_CHOICE_REMOVED',
            targetType: 'ARTWORK_CHOICE',
            targetId: id,
            metadata: {
              name: choice.name,
              targetKind: choice.targetKind,
              targetKey: choice.targetKey,
            },
          },
        });
        return { removed: true };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('ARTWORK_CHOICE_NOT_FOUND');
      throw error;
    }
  }
  async image(id: string, userId: number, admin: boolean, eggReader = false) {
    const asset = await this.prisma.artworkAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException();
    const eggAsset =
      !admin &&
      eggReader &&
      (await this.prisma.artworkChoice.findFirst({
        where: {
          targetKind: {
            in: ['EGG', 'PROFILE', 'EGG_SOURCE', 'PROFILE_SOURCE'],
          },
          OR: [{ bannerAssetId: id }, { iconAssetId: id }],
        },
        select: { id: true },
      }));
    if (!admin && !eggAsset) {
      const services = await this.forUser(userId);
      const allowed = Object.values(services).some((result) =>
        result.choices.some(
          (choice) => choice.bannerAssetId === id || choice.iconAssetId === id,
        ),
      );
      if (!allowed) throw new NotFoundException();
    }
    return this.store.read(asset.sha256);
  }
  async forUser(userId: number) {
    const services = await this.prisma.service.findMany({
      where: { userId },
      select: {
        id: true,
        categoryId: true,
        artworkChoiceId: true,
        egg: {
          select: {
            key: true,
            repositoryId: true,
            version: true,
            manifest: true,
          },
        },
        eggConfiguration: { select: { profileId: true } },
      },
    });
    const serviceTargets = serviceArtworkTargets;
    const targets = services.flatMap(serviceTargets);
    const choices = targets.length
      ? await this.prisma.artworkChoice.findMany({
          where: { isEnabled: true, OR: artworkQueryTargets(targets) },
          orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
        })
      : [];
    return Object.fromEntries(
      services.map((service) => {
        const allowed = serviceTargets(service);
        const eligible = choices.filter((choice) =>
          artworkMatchesTargets(choice, allowed),
        );
        return [
          service.id,
          resolveServiceArtwork(eligible, service.artworkChoiceId),
        ];
      }),
    );
  }
  async save(id: string | null, input: unknown, actorId: number) {
    const body = input as Record<string, unknown>;
    if (
      !body ||
      Object.keys(body).some(
        (key) =>
          ![
            'name',
            'targetKind',
            'referenceId',
            'profileId',
            'bannerAssetId',
            'iconAssetId',
            'isEnabled',
            'isDefault',
            'sortOrder',
            'version',
          ].includes(key),
      ) ||
      typeof body.name !== 'string' ||
      !body.name.trim() ||
      body.name.length > 100 ||
      typeof body.referenceId !== 'string' ||
      typeof body.isEnabled !== 'boolean' ||
      typeof body.isDefault !== 'boolean' ||
      !Number.isInteger(body.sortOrder) ||
      Math.abs(body.sortOrder as number) > 10000
    )
      throw new BadRequestException('INVALID_ARTWORK_CHOICE');
    let targetKey = body.referenceId;
    if (body.targetKind === 'EGG' || body.targetKind === 'PROFILE') {
      const egg = await this.prisma.egg.findUnique({
        where: { id: body.referenceId },
      });
      if (!egg) throw new BadRequestException('INVALID_ARTWORK_TARGET');
      if (
        body.targetKind === 'PROFILE' &&
        (typeof body.profileId !== 'string' ||
          !this.profiles(egg.manifest).some(
            (profile) => profile.id === body.profileId,
          ))
      )
        throw new BadRequestException('INVALID_ARTWORK_PROFILE');
      targetKey = artworkTargetKey(
        egg.repositoryId,
        egg.key,
        body.targetKind === 'PROFILE' ? (body.profileId as string) : undefined,
      );
    } else if (body.targetKind === 'CATEGORY') {
      if (
        !(await this.prisma.serviceCategory.findUnique({
          where: { id: body.referenceId },
        }))
      )
        throw new BadRequestException('INVALID_ARTWORK_TARGET');
    } else if (body.targetKind === 'SERVICE') {
      if (
        !(await this.prisma.service.findUnique({
          where: { id: body.referenceId },
        }))
      )
        throw new BadRequestException('INVALID_ARTWORK_TARGET');
    } else throw new BadRequestException('INVALID_ARTWORK_TARGET');
    for (const key of ['bannerAssetId', 'iconAssetId'])
      if (
        body[key] !== null &&
        (typeof body[key] !== 'string' ||
          !(await this.prisma.artworkAsset.findUnique({
            where: { id: body[key] as string },
          })))
      )
        throw new BadRequestException('INVALID_ARTWORK_ASSET');
    if (!body.bannerAssetId && !body.iconAssetId)
      throw new BadRequestException('ARTWORK_ASSET_REQUIRED');
    const data = {
      name: body.name.trim(),
      targetKind: body.targetKind as string,
      targetKey,
      bannerAssetId: body.bannerAssetId as string | null,
      iconAssetId: body.iconAssetId as string | null,
      isEnabled: body.isEnabled,
      isDefault: body.isDefault,
      sortOrder: body.sortOrder as number,
    };
    return this.prisma.$transaction(async (tx) => {
      // Serialize choices per target, including first-time inserts.
      if (id)
        await tx.$queryRaw`SELECT "id" FROM "ArtworkChoice" WHERE "id"=${id} FOR UPDATE`;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${data.targetKind + ':' + targetKey}))::text`;
      if (id) {
        const old = await tx.artworkChoice.findUnique({ where: { id } });
        if (!old) throw new NotFoundException();
        if (old.targetKind.endsWith('_SOURCE'))
          throw new BadRequestException('EGG_ARTWORK_SOURCE_READ_ONLY');
        if (old.version !== body.version)
          throw new ConflictException('ARTWORK_VERSION_CONFLICT');
      }
      if (data.isDefault && data.isEnabled)
        await tx.artworkChoice.updateMany({
          where: {
            targetKind: data.targetKind,
            targetKey,
            isDefault: true,
            ...(id ? { id: { not: id } } : {}),
          },
          data: { isDefault: false, version: { increment: 1 } },
        });
      const choice = await (id
        ? tx.artworkChoice.update({
            where: { id },
            data: { ...data, version: { increment: 1 } },
          })
        : tx.artworkChoice.create({ data }));
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: id ? 'ARTWORK_UPDATED' : 'ARTWORK_CREATED',
          targetType: 'ARTWORK_CHOICE',
          targetId: choice.id,
          metadata: { targetKind: data.targetKind, isEnabled: data.isEnabled },
        },
      });
      return choice;
    });
  }
  async forService(id: string, userId: number) {
    const service = await this.prisma.service.findFirst({
      where: { id, userId },
      select: {
        id: true,
        categoryId: true,
        artworkChoiceId: true,
        egg: {
          select: {
            key: true,
            repositoryId: true,
            version: true,
            manifest: true,
          },
        },
        eggConfiguration: { select: { profileId: true } },
      },
    });
    if (!service) throw new NotFoundException();
    const targets = serviceArtworkTargets(service);
    const choices = await this.prisma.artworkChoice.findMany({
      where: { isEnabled: true, OR: artworkQueryTargets(targets) },
      orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
    });
    return resolveServiceArtwork(choices.filter(choice => artworkMatchesTargets(choice, targets)), service.artworkChoiceId);
  }
  async select(id: string, userId: number, input: unknown) {
    const body = input as Record<string, unknown>;
    if (
      !body ||
      Object.keys(body).some((key) => key !== 'choiceId') ||
      !(body.choiceId === null || typeof body.choiceId === 'string')
    )
      throw new BadRequestException('INVALID_ARTWORK_SELECTION');
    const available = await this.forService(id, userId);
    if (
      body.choiceId !== null &&
      !available.choices.some((choice) => choice.id === body.choiceId)
    )
      throw new BadRequestException('ARTWORK_NOT_AVAILABLE');
    const result = await this.prisma.service.updateMany({
      where: { id, userId },
      data: { artworkChoiceId: body.choiceId as string | null },
    });
    if (!result.count) throw new NotFoundException();
    return this.forService(id, userId);
  }
}
