import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type {
  MarketplacePlugin,
  MarketplacePluginUpdate,
  MarketplaceRepository,
  MarketplaceUpdatesResponse,
  PluginCatalogUpdateInput,
  PluginCatalogUpdatePreview,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { MarketplaceRepositoriesService } from '../../marketplace/marketplace-repositories.service';
import { MarketplaceRegistryService } from '../../marketplace/marketplace-registry.service';
import { MarketplaceCommunityRegistryService } from '../../marketplace/marketplace-community-registry.service';
import { PluginUpdaterService } from '../plugin-updater.service';
import { newerPluginVersion } from '../plugin-update-version';
import { PluginPackageDownloadService } from './plugin-package-download.service';
import {
  assertPluginHostCompatibility,
  pluginHostCompatibility,
} from '../../sdk/plugin-host-compatibility';

@Injectable()
export class PluginCatalogUpdateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repositories: MarketplaceRepositoriesService,
    private readonly official: MarketplaceRegistryService,
    private readonly community: MarketplaceCommunityRegistryService,
    private readonly packages: PluginPackageDownloadService,
    private readonly updater: PluginUpdaterService,
  ) {}

  async check(): Promise<MarketplaceUpdatesResponse> {
    const installed = await this.prisma.plugin.findMany({
      where: {
        type: { in: ['LANGUAGE', 'THEME'] },
        status: { in: ['INSTALLED', 'DISABLED'] },
      },
      select: { id: true, type: true, version: true },
    });
    const sources = (await this.repositories.list()).repositories.filter(
      (source) => source.status === 'ENABLED',
    );
    const updates: MarketplacePluginUpdate[] = [];
    const errors: MarketplaceUpdatesResponse['errors'] = [];
    // Limit parallel registry fetches; a broken community source does not hide official updates.
    const queue = [...sources];
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        let source: MarketplaceRepository | undefined;
        while ((source = queue.shift())) {
          try {
            const registry = await this.registry(source);
            for (const plugin of installed) {
              const candidate = registry.plugins.find(
                (entry) =>
                  entry.id === plugin.id &&
                  entry.type.toUpperCase() === plugin.type,
              );
              if (
                candidate &&
                pluginHostCompatibility(candidate.compatibility).compatible &&
                newerPluginVersion(candidate.version, plugin.version)
              )
                updates.push({
                  pluginId: plugin.id,
                  installedVersion: plugin.version,
                  availableVersion: candidate.version,
                  repositoryId: source.id,
                  repositoryName: source.name,
                  repositoryUrl: source.url,
                  isOfficial: source.id === 'official',
                  downloadUrl: candidate.downloadUrl,
                  sha256: candidate.sha256.toLowerCase(),
                });
            }
          } catch {
            errors.push({
              repositoryId: source.id,
              repositoryName: source.name,
            });
          }
        }
      }),
    );
    updates.sort(
      (a, b) =>
        Number(b.isOfficial) - Number(a.isOfficial) ||
        a.repositoryName.localeCompare(b.repositoryName) ||
        a.pluginId.localeCompare(b.pluginId),
    );
    return { updates, errors, checkedAt: new Date().toISOString() };
  }

  async preview(
    id: string,
    repositoryId: string,
  ): Promise<PluginCatalogUpdatePreview> {
    const { source, candidate } = await this.candidate(id, repositoryId);
    const archive = await this.download(candidate);
    const preview = await this.updater.preview(id, archive);
    if (preview.availableVersion !== candidate.version)
      throw new BadRequestException('PLUGIN_CATALOG_PACKAGE_MISMATCH');
    return {
      ...preview,
      repositoryId: source.id,
      repositoryName: source.name,
      repositoryUrl: source.url,
      isOfficial: source.id === 'official',
      downloadUrl: candidate.downloadUrl,
    };
  }

  async update(actorId: number, id: string, input: PluginCatalogUpdateInput) {
    const { source, candidate } = await this.candidate(id, input.repositoryId);
    if (
      candidate.version !== input.availableVersion ||
      candidate.sha256.toLowerCase() !== input.sha256
    ) {
      throw new ConflictException('PLUGIN_CATALOG_CHANGED');
    }
    // Re-download and verify the exact selected bytes. No reusable mutable ZIP cache is trusted.
    const archive = await this.download(candidate);
    const preview = await this.updater.preview(id, archive);
    if (preview.availableVersion !== candidate.version)
      throw new BadRequestException('PLUGIN_CATALOG_PACKAGE_MISMATCH');
    return this.updater.update(
      actorId,
      id,
      archive,
      input.expectedUpdatedAt,
      input.sha256,
      { repositoryId: source.id, url: source.url },
    );
  }

  private registry(source: MarketplaceRepository) {
    return source.id === 'official'
      ? this.official.getOfficialRegistry(true)
      : this.community.getRegistry(source.url);
  }

  private async candidate(id: string, repositoryId: string) {
    const source = await this.repositories.getById(repositoryId);
    if (source.status !== 'ENABLED')
      throw new ConflictException('PLUGIN_REPOSITORY_DISABLED');
    const plugin = await this.prisma.plugin.findUnique({
      where: { id },
      select: { id: true, version: true, type: true, status: true },
    });
    if (!plugin) throw new NotFoundException('PLUGIN_CATALOG_NOT_FOUND');
    if (
      !['LANGUAGE', 'THEME'].includes(plugin.type) ||
      !['INSTALLED', 'DISABLED'].includes(plugin.status)
    ) {
      throw new ConflictException('PLUGIN_CATALOG_OPERATION_ACTIVE');
    }
    const candidate = (await this.registry(source)).plugins.find(
      (entry) => entry.id === id && entry.type.toUpperCase() === plugin.type,
    );
    if (!candidate || !newerPluginVersion(candidate.version, plugin.version))
      throw new ConflictException('PLUGIN_CATALOG_NO_UPDATE');
    // Recheck the declaration on confirmation; catalog eligibility can change after discovery.
    assertPluginHostCompatibility(candidate.compatibility);
    return { source, candidate };
  }

  private async download(candidate: MarketplacePlugin) {
    const archive = await this.packages.download(candidate.downloadUrl);
    if (
      createHash('sha256').update(archive).digest('hex') !==
      candidate.sha256.toLowerCase()
    ) {
      throw new BadRequestException('PLUGIN_CATALOG_CHECKSUM_MISMATCH');
    }
    return archive;
  }
}
