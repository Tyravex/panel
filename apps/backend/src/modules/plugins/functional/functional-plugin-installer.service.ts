import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import {
  NATIVE_PLUGIN_DEFINITIONS,
  lockNativePlugin,
  nativePluginDefinition,
} from './native-plugin-registry';
import { applyNativePluginMigrations } from './native-plugin-migrations';
import { newerPluginVersion } from '../updates/plugin-update-version';
import type {
  NativePluginInventoryEntry,
  NativePluginInstallOptions,
  NativePluginUpgradeOptions,
} from '@shared/types';
import {
  assertPluginHostCompatibility,
  pluginHostCompatibility,
} from '../sdk/plugin-host-compatibility';

@Injectable()
export class FunctionalPluginInstallerService {
  constructor(private readonly prisma: PrismaService) {}

  async localCatalog(): Promise<NativePluginInventoryEntry[]> {
    return Promise.all(
      NATIVE_PLUGIN_DEFINITIONS.map(async ({ manifest }) => ({
        manifest,
        compatibilityStatus: pluginHostCompatibility(manifest.compatibility),
        source: 'BUNDLED' as const,
        installed: await this.prisma.plugin.findUnique({
          where: { id: manifest.id },
          select: { status: true, version: true },
        }),
      })),
    );
  }

  private definition(id: string, confirmation: string) {
    const definition = nativePluginDefinition(id);
    if (!definition) throw new NotFoundException('PLUGIN_NOT_FOUND');
    if (confirmation !== id)
      throw new BadRequestException('PLUGIN_CONFIRMATION_REQUIRED');
    return definition;
  }

  async install(
    id: string,
    actorId: number,
    confirmation: string,
    options: NativePluginInstallOptions = {},
  ) {
    const definition = this.definition(id, confirmation);
    const { manifest } = definition;
    if (
      options.expectedVersion !== undefined &&
      options.expectedVersion !== manifest.version
    )
      throw new ConflictException('PLUGIN_CATALOG_CHANGED');
    assertPluginHostCompatibility(manifest.compatibility);
    return this.prisma.$transaction(
      async (tx) => {
        await lockNativePlugin(tx, id);
        if (await tx.plugin.findUnique({ where: { id } }))
          throw new ConflictException('PLUGIN_ALREADY_INSTALLED');
        // Schema creation is explicit and transactional, never an application startup hook.
        await applyNativePluginMigrations(tx, definition);
        for (const name of manifest.permissions) {
          const permission = await tx.permission.upsert({
            where: { name },
            create: { name },
            update: {},
          });
          // Existing custom roles and memberships are not changed automatically.
          const owner = await tx.role.findUnique({ where: { name: 'Owner' } });
          if (owner)
            await tx.role.update({
              where: { id: owner.id },
              data: { permissions: { connect: { id: permission.id } } },
            });
        }
        await definition.afterInstall?.(tx);
        if (options.startDisabled) await definition.onDisable?.(tx);
        const plugin = await tx.plugin.create({
          data: {
            id,
            type: 'INTEGRATION',
            version: manifest.version,
            status: options.startDisabled ? 'DISABLED' : 'INSTALLED',
            storagePath: `native/${id}`,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PLUGIN_LOCAL_INSTALLED',
            targetType: 'Plugin',
            targetId: id,
            metadata: { version: manifest.version },
          },
        });
        return {
          id: plugin.id,
          version: plugin.version,
          status: plugin.status,
        };
      },
      { timeout: 30000 },
    );
  }

  async uninstall(
    id: string,
    actorId: number,
    confirmation: string,
    deleteData: boolean,
  ) {
    const definition = this.definition(id, confirmation);
    return this.prisma.$transaction(async (tx) => {
      await lockNativePlugin(tx, id);
      const rows = await tx.$queryRaw<
        Array<{ status: string; storagePath: string }>
      >`SELECT status, "storagePath" FROM "Plugin" WHERE id=${id} AND type='INTEGRATION' FOR UPDATE`;
      if (!rows.length || rows[0].storagePath !== `native/${id}`)
        throw new NotFoundException('PLUGIN_NOT_FOUND');
      if (rows[0].status !== 'DISABLED')
        throw new ConflictException('PLUGIN_DISABLE_FIRST');
      await definition.beforeUninstall?.(tx);
      if (deleteData) await definition.removeData(tx);
      // Permission assignments remain stored; runtime permission projection suspends inactive plugin grants.
      await tx.plugin.delete({ where: { id } });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'PLUGIN_LOCAL_UNINSTALLED',
          targetType: 'Plugin',
          targetId: id,
          metadata: { deleteData },
        },
      });
      return { id, removed: true, dataRetained: !deleteData };
    });
  }

  async upgrade(
    id: string,
    actorId: number,
    confirmation: string,
    options: NativePluginUpgradeOptions = {},
  ) {
    const definition = this.definition(id, confirmation);
    const { manifest } = definition;
    if (
      options.expectedVersion !== undefined &&
      options.expectedVersion !== manifest.version
    )
      throw new ConflictException('PLUGIN_CATALOG_CHANGED');
    assertPluginHostCompatibility(manifest.compatibility);
    return this.prisma.$transaction(
      async (tx) => {
        await lockNativePlugin(tx, id);
        const storagePath = `native/${id}`;
        const plugin = await tx.$queryRaw<
          Array<{ status: string; version: string }>
        >`SELECT status, version FROM "Plugin" WHERE id=${id} AND "storagePath"=${storagePath} AND type='INTEGRATION' FOR UPDATE`;
        if (
          !plugin.length ||
          !['INSTALLED', 'DISABLED'].includes(plugin[0].status)
        )
          throw new ConflictException('PLUGIN_NOT_FOUND');
        if (
          options.expectedInstalledVersion !== undefined &&
          options.expectedInstalledVersion !== plugin[0].version
        )
          throw new ConflictException('PLUGIN_CATALOG_CHANGED');
        if (
          typeof plugin[0].version !== 'string' ||
          !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(plugin[0].version) ||
          newerPluginVersion(plugin[0].version, manifest.version)
        )
          throw new ConflictException('PLUGIN_NATIVE_VERSION_UNSUPPORTED');
        await applyNativePluginMigrations(tx, definition);
        await tx.plugin.update({
          where: { id },
          data: { version: manifest.version },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PLUGIN_LOCAL_UPDATED',
            targetType: 'Plugin',
            targetId: id,
            metadata: { version: manifest.version },
          },
        });
        return { id, version: manifest.version, status: plugin[0].status };
      },
      { timeout: 30000 },
    );
  }
}
