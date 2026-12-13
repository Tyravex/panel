import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '@/prisma/prisma.service';
import {
  lockNativePlugin,
  nativePluginDefinition,
} from '../functional/native-plugin-registry';
import { supportsNativePluginVersion } from '../functional/native-plugin-version';
import { assertPluginHostCompatibility } from '../sdk/plugin-host-compatibility';
import { readPresentationManifest } from '../metadata/plugin-presentation-reader';
import { validateLanguagePluginManifest } from '../languages/language-plugin-manifest';
import { validateThemePluginManifest } from '@/modules/themes/plugin/theme-plugin-manifest';

type StablePluginStatus = 'INSTALLED' | 'DISABLED';
export interface PluginEnablePin {
  version: string;
  storagePath: string;
}

@Injectable()
export class PluginLifecycleService {
  constructor(private readonly prisma: PrismaService) {}

  enable(id: string, actorId: number, expected?: PluginEnablePin) {
    return this.changeStatus(id, 'INSTALLED', actorId, expected);
  }

  disable(id: string, actorId: number) {
    return this.changeStatus(id, 'DISABLED', actorId);
  }

  private async changeStatus(
    id: string,
    targetStatus: StablePluginStatus,
    actorId: number,
    expected?: PluginEnablePin,
  ) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) {
      throw new ConflictException(
        'A valid administrator identity is required.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const native = nativePluginDefinition(id);
      if (native) await lockNativePlugin(tx, id);
      const plugin = await tx.plugin.findUnique({
        where: { id },
        select: {
          id: true,
          type: true,
          version: true,
          status: true,
          storagePath: true,
        },
      });

      if (!plugin) {
        throw new NotFoundException('Plugin not found.');
      }
      if (
        expected &&
        (plugin.version !== expected.version ||
          plugin.storagePath !== expected.storagePath)
      )
        throw new ConflictException('PLUGIN_CHANGED_AFTER_SELECTION');
      if (targetStatus === 'INSTALLED') {
        if (native)
          assertPluginHostCompatibility(native.manifest.compatibility);
        else if (plugin.storagePath?.startsWith('native/'))
          throw new ConflictException('PLUGIN_NATIVE_CODE_UNAVAILABLE');
        else if (plugin.type === 'LANGUAGE' || plugin.type === 'THEME') {
          const manifest = await readPresentationManifest(
            plugin.storagePath,
          ).catch(() => undefined);
          // Legacy packages have no declaration. Invalid or missing storage remains handled by the existing loader.
          if (
            validateLanguagePluginManifest(manifest) ||
            validateThemePluginManifest(manifest)
          )
            assertPluginHostCompatibility(manifest.compatibility);
        }
      }
      if (
        native &&
        (plugin.type !== 'INTEGRATION' || plugin.storagePath !== `native/${id}`)
      ) {
        throw new ConflictException('PLUGIN_NATIVE_REGISTRATION_INVALID');
      }
      if (
        targetStatus === 'INSTALLED' &&
        native &&
        !supportsNativePluginVersion(native.manifest, plugin.version)
      )
        throw new ConflictException('PLUGIN_NATIVE_VERSION_UNSUPPORTED');

      if (plugin.status !== 'INSTALLED' && plugin.status !== 'DISABLED') {
        throw new ConflictException(
          'Plugin cannot be changed in its current state.',
        );
      }

      if (plugin.status === targetStatus) {
        throw new ConflictException(
          targetStatus === 'INSTALLED'
            ? 'Plugin is already enabled.'
            : 'Plugin is already disabled.',
        );
      }

      const updated = await tx.plugin.updateMany({
        where: {
          id,
          status: plugin.status,
          ...(expected
            ? { version: expected.version, storagePath: expected.storagePath }
            : {}),
        },
        data: {
          status: targetStatus,
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException('Plugin was modified concurrently.');
      }

      if (native && targetStatus === 'DISABLED') await native.onDisable?.(tx);

      if (plugin.type === 'LANGUAGE') {
        const updatedLanguages = await tx.language.updateMany({
          where: {
            pluginId: id,
            isBuiltIn: false,
          },
          data: {
            isEnabled: targetStatus === 'INSTALLED',
          },
        });

        if (updatedLanguages.count !== 1) {
          throw new ConflictException(
            'Plugin language registration is missing or inconsistent.',
          );
        }
      }

      await tx.adminAuditLog.create({
        data: {
          actorId,
          action:
            targetStatus === 'INSTALLED' ? 'plugin.enabled' : 'plugin.disabled',
          targetType: 'Plugin',
          targetId: id,
          metadata: {
            version: plugin.version,
            previousStatus: plugin.status,
            newStatus: targetStatus,
          },
        },
      });

      return tx.plugin.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          type: true,
          version: true,
          status: true,
          sourceRepository: true,
          installedAt: true,
          updatedAt: true,
        },
      });
    });
  }
}
