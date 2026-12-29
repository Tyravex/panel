import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ArtworkChoice, EggArtwork, EggManifest } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { ArtworkService } from '../artwork.service';
import {
  artworkTargetKey,
  sourceArtworkTargetKey,
} from '../artwork-resolution';
import { EggArtworkDownloadService } from './egg-artwork-download.service';
import { pinnedArtworkUrl, validateEggArtwork } from './egg-artwork-manifest';
import { isArtworkTargetConstraintError } from './egg-artwork-schema-error';
import { eggArtworkEntries } from './egg-artwork-entries';

@Injectable()
export class EggArtworkImportService {
  private readonly logger = new Logger(EggArtworkImportService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly artwork: ArtworkService,
    private readonly download: EggArtworkDownloadService,
  ) {}
  private async egg(id: string) {
    const egg = await this.prisma.egg.findUnique({ where: { id } });
    if (!egg) throw new NotFoundException('Egg not found');
    return egg;
  }
  async summary(id: string) {
    const egg = await this.egg(id),
      manifest = egg.manifest as unknown as EggManifest;
    const profiles = manifest.catalog?.profiles ?? [];
    const targets = [
      {
        targetKind: 'EGG',
        targetKey: artworkTargetKey(egg.repositoryId, egg.key),
      },
      {
        targetKind: 'EGG_SOURCE',
        targetKey: sourceArtworkTargetKey(
          egg.repositoryId,
          egg.key,
          egg.version,
        ),
      },
      ...profiles.flatMap((profile) => [
        {
          targetKind: 'PROFILE',
          targetKey: artworkTargetKey(egg.repositoryId, egg.key, profile.id),
        },
        {
          targetKind: 'PROFILE_SOURCE',
          targetKey: sourceArtworkTargetKey(
            egg.repositoryId,
            egg.key,
            egg.version,
            profile.id,
          ),
        },
      ]),
    ];
    const choices = await this.prisma.artworkChoice.findMany({
      where: { OR: targets },
      orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }],
    });
    return {
      choices,
      declared:
        !!manifest.artwork || profiles.some((profile) => !!profile.artwork),
      canImport:
        typeof (egg.provenance as { commit?: unknown } | null)?.commit ===
        'string',
    };
  }
  async import(id: string, actorId: number | null) {
    const egg = await this.egg(id),
      manifest = egg.manifest as unknown as EggManifest;
    const declarations: {
      profileId?: string;
      name: string;
      artwork: EggArtwork;
    }[] = [];
    if (manifest.artwork)
      declarations.push({ name: egg.name, artwork: manifest.artwork });
    for (const profile of manifest.catalog?.profiles ?? [])
      if (profile.artwork)
        declarations.push({
          profileId: profile.id,
          name: profile.name,
          artwork: profile.artwork,
        });
    const entries = declarations.flatMap((entry) =>
      eggArtworkEntries(entry.name, entry.artwork).map((choice) => ({
        ...choice,
        profileId: entry.profileId,
      })),
    );
    if (!entries.length) return { imported: 0 };
    // Normalize every source before publishing any choice. Existing admin choices are never touched.
    const prepared: Array<{
      id: string;
      data: Omit<ArtworkChoice, 'id' | 'version'>;
    }> = [];
    const cachedAssets = new Map<string, string>();
    for (const entry of entries) {
      validateEggArtwork(entry.artwork);
      const assets: {
        bannerAssetId: string | null;
        iconAssetId: string | null;
      } = { bannerAssetId: null, iconAssetId: null };
      for (const kind of ['banner', 'icon'] as const) {
        const ref = entry.artwork[kind];
        if (!ref) continue;
        const cacheKey = `${ref.path}:${ref.sha256}`;
        const cached = cachedAssets.get(cacheKey);
        if (cached) {
          assets[kind === 'banner' ? 'bannerAssetId' : 'iconAssetId'] = cached;
          continue;
        }
        const data = await this.download.download(
          pinnedArtworkUrl(egg.provenance, ref.path),
        );
        if (createHash('sha256').update(data).digest('hex') !== ref.sha256)
          throw new BadRequestException('EGG_ARTWORK_HASH_MISMATCH');
        const asset = await this.artwork.upload(
          `${entry.name} ${kind}`.slice(0, 100),
          data,
        );
        assets[kind === 'banner' ? 'bannerAssetId' : 'iconAssetId'] = asset.id;
        cachedAssets.set(cacheKey, asset.id);
      }
      const targetKey = sourceArtworkTargetKey(
        egg.repositoryId,
        egg.key,
        egg.version,
        entry.profileId,
      );
      prepared.push({
        id: `egg-artwork-${createHash('sha256')
          .update(
            entry.bannerId
              ? `${targetKey}:banner:${entry.bannerId}`
              : entry.iconId
                ? `${targetKey}:icon:${entry.iconId}`
                : targetKey,
          )
          .digest('hex')}`,
        data: {
          targetKind: entry.profileId ? 'PROFILE_SOURCE' : 'EGG_SOURCE',
          targetKey,
          name: entry.name.slice(0, 100),
          ...assets,
          isEnabled: true,
          isDefault: entry.isDefault,
          sortOrder: entry.sortOrder,
        },
      });
    }
    await this.prisma
      .$transaction(async (tx) => {
        for (const entry of prepared)
          await tx.artworkChoice.upsert({
            where: { id: entry.id },
            create: { id: entry.id, ...entry.data },
            update: { ...entry.data, version: { increment: 1 } },
          });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'EGG_ARTWORK_IMPORTED',
            targetType: 'EGG',
            targetId: id,
            metadata: { choices: prepared.length },
          },
        });
      })
      .catch((error: unknown) => {
        if (isArtworkTargetConstraintError(error))
          throw new ServiceUnavailableException('EGG_ARTWORK_SCHEMA_OUTDATED');
        throw error;
      });
    return { imported: prepared.length };
  }
  async tryImport(id: string, actorId: number | null) {
    try {
      return await this.import(id, actorId);
    } catch {
      this.logger.warn(
        'Optional Egg artwork import failed; existing artwork was preserved.',
      );
      return { imported: 0, warning: 'EGG_ARTWORK_IMPORT_FAILED' };
    }
  }
}
