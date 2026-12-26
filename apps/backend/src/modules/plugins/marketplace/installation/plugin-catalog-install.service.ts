import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PluginCatalogInstallInput } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { PluginInstallerService } from '../../installation/plugin-installer.service';
import { inspectPluginZip } from '../../package/plugin-zip-reader';
import { assertPluginHostCompatibility } from '../../sdk/plugin-host-compatibility';
import { PluginPackageDownloadService } from '../../updates/catalog/plugin-package-download.service';
import { MarketplaceRegistryService } from '../marketplace-registry.service';
import { MarketplaceRepositoriesService } from '../marketplace-repositories.service';

@Injectable()
export class PluginCatalogInstallService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: MarketplaceRegistryService,
    private readonly repositories: MarketplaceRepositoriesService,
    private readonly packages: PluginPackageDownloadService,
    private readonly installer: PluginInstallerService,
  ) {}

  async install(id: string, input: PluginCatalogInstallInput) {
    // The request selects an official catalog entry, never a client-provided download URL.
    const source = await this.repositories.getById('official');
    if (!source.isOfficial || source.status !== 'ENABLED')
      throw new ConflictException('PLUGIN_REPOSITORY_DISABLED');
    const candidate = (
      await this.registry.getOfficialRegistry(true)
    ).plugins.find((entry) => entry.id === id);
    if (!candidate) throw new NotFoundException('PLUGIN_CATALOG_NOT_FOUND');
    if (!['language', 'theme'].includes(candidate.type))
      throw new BadRequestException('PLUGIN_CATALOG_TYPE_UNSUPPORTED');
    if (
      candidate.version !== input.version ||
      candidate.sha256.toLowerCase() !== input.sha256
    ) {
      throw new ConflictException('PLUGIN_CATALOG_CHANGED');
    }
    assertPluginHostCompatibility(candidate.compatibility);
    if (
      await this.prisma.plugin.findUnique({
        where: { id },
        select: { id: true },
      })
    ) {
      throw new ConflictException('PLUGIN_ALREADY_INSTALLED');
    }
    const archive = await this.packages.download(candidate.downloadUrl);
    if (createHash('sha256').update(archive).digest('hex') !== input.sha256) {
      throw new BadRequestException('PLUGIN_CATALOG_CHECKSUM_MISMATCH');
    }
    const { manifest } = await inspectPluginZip(archive);
    if (
      manifest.id !== id ||
      manifest.version !== input.version ||
      manifest.type !== candidate.type
    ) {
      throw new BadRequestException('PLUGIN_CATALOG_PACKAGE_MISMATCH');
    }
    // Only the fully verified bytes reach the existing transactional filesystem/database installer.
    // Its unique reservation also rejects concurrent installation attempts for this plugin.
    return input.startDisabled === true
      ? this.installer.installLanguagePackage(archive, source.url, {
          startDisabled: true,
        })
      : this.installer.installLanguagePackage(archive, source.url);
  }
}
