import { assertPluginHostCompatibility } from '../sdk/plugin-host-compatibility';
import type { PluginCompatibility } from '@shared/types';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import type { PluginUpdatePreview } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { inspectPluginZip } from '../package/plugin-zip-reader';
import {
  stagePluginPackage,
  discardStagedPluginPackage,
} from '../package/plugin-package-staging';
import { getPluginStorageRoot } from '../storage/plugin-storage.config';
import { newerPluginVersion } from './plugin-update-version';

@Injectable()
export class PluginUpdaterService {
  private readonly logger = new Logger(PluginUpdaterService.name);
  constructor(private readonly prisma: PrismaService) {}

  async preview(id: string, archive: Buffer): Promise<PluginUpdatePreview> {
    const inspection = await inspectPluginZip(archive);
    const plugin = await this.prisma.plugin.findUnique({ where: { id } });
    if (!plugin) throw new NotFoundException('Plugin not found');
    this.assertTarget(plugin, inspection.manifest);
    return {
      id,
      installedVersion: plugin.version,
      availableVersion: inspection.manifest.version,
      expectedUpdatedAt: plugin.updatedAt.toISOString(),
      sha256: createHash('sha256').update(archive).digest('hex'),
    };
  }

  async update(
    actorId: number,
    id: string,
    archive: Buffer,
    expectedUpdatedAt: string,
    expectedSha256: string,
    source?: { repositoryId: string; url: string },
  ) {
    if (
      !/^[a-f0-9]{64}$/.test(expectedSha256 ?? '') ||
      createHash('sha256').update(archive).digest('hex') !== expectedSha256 ||
      !expectedUpdatedAt ||
      Number.isNaN(Date.parse(expectedUpdatedAt))
    )
      throw new BadRequestException('Preview this ZIP before updating');
    const staged = await stagePluginPackage(archive);
    const manifest = staged.inspection.manifest;
    const root = getPluginStorageRoot();
    const directory = resolve(root, `${id}-${randomUUID()}`);
    // The route ID is untrusted; only direct children of the configured storage root are allowed.
    if (
      !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(id) ||
      dirname(directory) !== resolve(root) ||
      !directory.startsWith(resolve(root) + sep)
    ) {
      await discardStagedPluginPackage(staged);
      throw new BadRequestException('Invalid plugin ID');
    }
    let owned = false;
    let committed = false;
    try {
      await mkdir(directory, { mode: 0o700 });
      owned = true;
      await rename(staged.stagingPath, join(directory, 'package'));
      const storagePath = `${directory.slice(resolve(root).length + 1)}/package`;
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Plugin" WHERE "id" = ${id} FOR UPDATE`;
        const plugin = await tx.plugin.findUnique({ where: { id } });
        if (!plugin) throw new NotFoundException('Plugin not found');
        if (plugin.updatedAt.toISOString() !== expectedUpdatedAt)
          throw new ConflictException(
            'Plugin changed after preview; preview again',
          );
        this.assertTarget(plugin, manifest);
        if (source && source.repositoryId !== 'official') {
          await tx.$queryRaw`SELECT "id" FROM "PluginRepository" WHERE "id" = ${source.repositoryId} FOR SHARE`;
          const repository = await tx.pluginRepository.findUnique({
            where: { id: source.repositoryId },
          });
          if (
            !repository ||
            repository.status !== 'ENABLED' ||
            repository.url !== source.url
          ) {
            throw new ConflictException('PLUGIN_REPOSITORY_DISABLED');
          }
        }
        if (manifest.type === 'language') {
          const languages = await tx.language.findMany({
            where: { pluginId: id },
          });
          if (
            languages.length !== 1 ||
            languages[0].code !== manifest.language.code ||
            languages[0].isBuiltIn
          )
            throw new ConflictException(
              'An update cannot change the registered language code',
            );
          await tx.language.update({
            where: { code: languages[0].code },
            data: { name: manifest.language.name },
          });
        } else {
          const themes = await tx.panelTheme.findMany({
            where: { pluginId: id },
            orderBy: { key: 'asc' },
          });
          const keys = manifest.themes
            .map((theme) => `plugin.${id}.${theme.key}`)
            .sort();
          if (
            JSON.stringify(themes.map((theme) => theme.key)) !==
            JSON.stringify(keys)
          )
            throw new ConflictException(
              'An update must preserve registered theme keys',
            );
          for (const theme of manifest.themes)
            await tx.panelTheme.update({
              where: { key: `plugin.${id}.${theme.key}` },
              data: {
                name: theme.name,
                description: theme.description,
                tokens: theme.tokens,
              },
            });
        }
        const updated = await tx.plugin.update({
          where: { id },
          data: {
            version: manifest.version,
            storagePath,
            sourceRepository: source?.url ?? null,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PLUGIN_UPDATED',
            targetType: 'PLUGIN',
            targetId: id,
            metadata: {
              previousVersion: plugin.version,
              version: manifest.version,
              previousStoragePath: plugin.storagePath,
              storagePath,
              sha256: expectedSha256,
              sourceRepository: source?.url ?? null,
            },
          },
        });
        return {
          id: updated.id,
          version: updated.version,
          status: updated.status,
          previousVersion: plugin.version,
        };
      });
      committed = true;
      return result;
    } finally {
      // Old package directories remain untouched, including after a successful update.
      if (owned && !committed) {
        // Preserve a published package when a database commit acknowledgement was lost.
        try {
          const current = await this.prisma.plugin.findUnique({
            where: { id },
            select: { storagePath: true },
          });
          if (
            current?.storagePath !==
            `${directory.slice(resolve(root).length + 1)}/package`
          )
            await rm(directory, { recursive: true, force: false });
        } catch {
          this.logger.warn(
            'Plugin package preserved because commit state or cleanup is uncertain',
          );
        }
      }
      try {
        await discardStagedPluginPackage(staged);
      } catch {
        this.logger.warn('Plugin update staging cleanup requires attention.');
      }
    }
  }

  private assertTarget(
    plugin: { id: string; type: string; version: string; status: string },
    manifest: {
      id: string;
      type: string;
      version: string;
      compatibility?: PluginCompatibility;
    },
  ) {
    assertPluginHostCompatibility(manifest.compatibility);
    if (!['INSTALLED', 'DISABLED'].includes(plugin.status))
      throw new ConflictException(
        'Plugin operation is active or requires recovery',
      );
    if (
      manifest.id !== plugin.id ||
      manifest.type.toUpperCase() !== plugin.type ||
      !['LANGUAGE', 'THEME'].includes(plugin.type)
    )
      throw new BadRequestException(
        'Update package must match the plugin ID and type',
      );
    if (!newerPluginVersion(manifest.version, plugin.version))
      throw new ConflictException('Choose a newer plugin version');
  }
}
