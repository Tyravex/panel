import { Injectable, NotFoundException, Optional } from '@nestjs/common';

import { PrismaService } from '@/prisma/prisma.service';
import type { PluginRecord } from '@shared/types';
import { PluginPresentationProvider } from './metadata/plugin-presentation.provider';
import { MarketplaceRegistryService } from './marketplace/marketplace-registry.service';

import {
  loadLanguagePlugin,
  type LoadedLanguagePlugin,
} from './languages/language-plugin-loader';

@Injectable()
export class PluginsService {
  private readonly presentations: PluginPresentationProvider;
  constructor(
    private readonly prisma: PrismaService,
    @Optional() registry?: MarketplaceRegistryService,
  ) {
    this.presentations = new PluginPresentationProvider(
      undefined,
      undefined,
      (plugin) =>
        registry?.getCachedPluginMetadata(
          plugin.id,
          plugin.version,
          plugin.type,
        ),
    );
  }

  /**
   * Returns installed plugins for the administration panel.
   * Internal filesystem paths are never exposed.
   */
  async listForAdmin(): Promise<PluginRecord<Date>[]> {
    const plugins = await this.prisma.plugin.findMany({
      select: {
        id: true,
        type: true,
        version: true,
        status: true,
        sourceRepository: true,
        installedAt: true,
        updatedAt: true,
        storagePath: true,
      },
      orderBy: {
        installedAt: 'desc',
      },
    });
    return Promise.all(plugins.map((plugin) => this.forAdmin(plugin)));
  }

  /**
   * Returns safe metadata for a single plugin.
   */
  async getForAdmin(id: string): Promise<PluginRecord<Date>> {
    const plugin = await this.prisma.plugin.findUnique({
      where: {
        id,
      },
      select: {
        id: true,
        type: true,
        version: true,
        status: true,
        sourceRepository: true,
        installedAt: true,
        updatedAt: true,
        storagePath: true,
      },
    });

    if (!plugin) {
      throw new NotFoundException('Plugin not found');
    }

    return this.forAdmin(plugin);
  }

  private async forAdmin<
    T extends {
      id: string;
      type: string;
      version: string;
      status: string;
      storagePath: string;
      updatedAt: Date;
    },
  >(plugin: T) {
    const { storagePath, ...safe } = plugin;
    const metadata = await this.presentations.getMetadata({
      ...plugin,
      storagePath,
    });
    return metadata ? { ...safe, ...metadata } : safe;
  }

  /**
   * Finds a locally registered plugin.
   *
   * A database record alone does not prove
   * that the plugin files are valid or trusted.
   */
  async findById(id: string) {
    return this.prisma.plugin.findUnique({
      where: {
        id,
      },
    });
  }

  /**
   * Finds a language plugin marked as installed.
   */
  async findInstalledLanguagePlugin(id: string) {
    return this.prisma.plugin.findFirst({
      where: {
        id,
        type: 'LANGUAGE',
        status: 'INSTALLED',
      },
    });
  }

  /**
   * Loads a language plugin and verifies that its
   * manifest matches the database registry.
   *
   * Only enabled languages may be loaded.
   */
  async loadEnabledLanguagePlugin(
    languageCode: string,
  ): Promise<LoadedLanguagePlugin | null> {
    const language = await this.prisma.language.findFirst({
      where: {
        code: languageCode,
        isEnabled: true,
        isBuiltIn: false,
        pluginId: {
          not: null,
        },
      },
      select: {
        code: true,
        pluginId: true,
      },
    });

    if (!language?.pluginId) {
      return null;
    }

    const plugin = await this.findInstalledLanguagePlugin(language.pluginId);

    if (!plugin) {
      return null;
    }

    const loaded = await loadLanguagePlugin(plugin.storagePath);

    if (
      loaded.manifest.id !== plugin.id ||
      loaded.manifest.version !== plugin.version ||
      loaded.manifest.language.code !== language.code
    ) {
      throw new Error('Language plugin manifest does not match the registry.');
    }

    return loaded;
  }
}
