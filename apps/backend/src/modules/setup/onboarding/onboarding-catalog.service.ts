import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type {
  MarketplacePlugin,
  SetupOnboardingCatalog,
  SetupOnboardingCatalogItem,
  SetupOnboardingItemInput,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { MarketplaceRegistryService } from '@/modules/plugins/marketplace/marketplace-registry.service';
import {
  NATIVE_PLUGIN_DEFINITIONS,
  nativePluginDefinition,
} from '@/modules/plugins/functional/native-plugin-registry';
import { pluginHostCompatibility } from '@/modules/plugins/sdk/plugin-host-compatibility';
import { supportsNativePluginVersion } from '@/modules/plugins/functional/native-plugin-version';
import { EggRepositorySyncService } from '@/modules/eggs/egg-repository-sync.service';
import {
  TYRAVEX_EGGS_INDEX,
  eggDigest,
} from '@/modules/eggs/catalog/egg-source';
import { newerEggVersion } from '@/modules/eggs/catalog/egg-system-tags';

export const bundledPluginDigest = (manifest: unknown) =>
  createHash('sha256').update(JSON.stringify(manifest)).digest('hex');

@Injectable()
export class OnboardingCatalogService {
  constructor(
    private readonly db: PrismaService,
    private readonly marketplace: MarketplaceRegistryService,
    private readonly eggSync: EggRepositorySyncService,
  ) {}

  private pluginState(
    installed:
      | { type: string; version: string; status: string; storagePath: string }
      | undefined,
    expected: { type: string; version: string; nativeId?: string },
  ): Pick<SetupOnboardingCatalogItem, 'state' | 'reason'> {
    if (!installed) return { state: 'AVAILABLE' };
    if (
      installed.type !== expected.type ||
      (expected.nativeId
        ? installed.storagePath !== `native/${expected.nativeId}` ||
          !supportsNativePluginVersion(
            nativePluginDefinition(expected.nativeId)!.manifest,
            installed.version,
          )
        : installed.version !== expected.version ||
          installed.storagePath.startsWith('native/'))
    )
      return {
        state: 'UNAVAILABLE',
        reason: 'SETUP_ONBOARDING_MANAGE_EXISTING_PLUGIN',
      };
    return installed.status === 'INSTALLED'
      ? { state: 'INSTALLED' }
      : installed.status === 'DISABLED'
        ? { state: 'DISABLED' }
        : { state: 'UNAVAILABLE', reason: 'SETUP_ONBOARDING_OPERATION_ACTIVE' };
  }
  async officialRepository() {
    const repository = await this.db.eggRepository.findFirst({
      where: {
        url: TYRAVEX_EGGS_INDEX,
        isOfficial: true,
        archivedAt: null,
        status: 'ENABLED',
      },
      select: { id: true },
    });
    if (!repository)
      throw new ConflictException(
        'SETUP_ONBOARDING_OFFICIAL_EGG_SOURCE_UNAVAILABLE',
      );
    return repository;
  }

  async get(): Promise<SetupOnboardingCatalog> {
    const installed = await this.db.plugin.findMany({
      select: {
        id: true,
        type: true,
        version: true,
        status: true,
        storagePath: true,
      },
    });
    const plugins: SetupOnboardingCatalogItem[] = NATIVE_PLUGIN_DEFINITIONS.map(
      ({ manifest }) => {
        const compatibility = pluginHostCompatibility(manifest.compatibility);
        return {
          kind: 'plugin',
          id: manifest.id,
          name: manifest.name ?? manifest.id,
          description: manifest.description,
          ...(manifest.presentation
            ? { presentation: structuredClone(manifest.presentation) }
            : {}),
          ...(installed.find((row) => row.id === manifest.id)
            ? {
                installedVersion: installed.find(
                  (row) => row.id === manifest.id,
                )!.version,
              }
            : {}),
          version: manifest.version,
          sha256: bundledPluginDigest(manifest),
          source: 'BUNDLED',
          ...(compatibility.compatible
            ? this.pluginState(
                installed.find((row) => row.id === manifest.id),
                {
                  type: 'INTEGRATION',
                  version: manifest.version,
                  nativeId: manifest.id,
                },
              )
            : {
                state: 'UNAVAILABLE',
                reason: `PLUGIN_COMPATIBILITY_${compatibility.code}`,
              }),
        };
      },
    );
    const errors: string[] = [];
    const [remote, eggs] = await Promise.allSettled([
      this.marketplace.getOfficialRegistry(),
      this.eggCatalog(),
    ]);
    if (remote.status === 'fulfilled')
      for (const candidate of remote.value.plugins) {
        if (
          !['language', 'theme'].includes(candidate.type) ||
          plugins.some((item) => item.id === candidate.id)
        )
          continue;
        const compatibility = pluginHostCompatibility(candidate.compatibility);
        plugins.push({
          kind: 'plugin',
          id: candidate.id,
          name: candidate.name,
          description: candidate.description,
          ...(candidate.presentation
            ? { presentation: structuredClone(candidate.presentation) }
            : {}),
          ...(installed.find((row) => row.id === candidate.id)
            ? {
                installedVersion: installed.find(
                  (row) => row.id === candidate.id,
                )!.version,
              }
            : {}),
          version: candidate.version,
          sha256: candidate.sha256.toLowerCase(),
          source: 'OFFICIAL',
          ...(compatibility.compatible
            ? this.pluginState(
                installed.find((row) => row.id === candidate.id),
                {
                  type: candidate.type.toUpperCase(),
                  version: candidate.version,
                },
              )
            : {
                state: 'UNAVAILABLE',
                reason: `PLUGIN_COMPATIBILITY_${compatibility.code}`,
              }),
        });
      }
    else errors.push('SETUP_ONBOARDING_PLUGIN_CATALOG_UNAVAILABLE');
    if (eggs.status === 'rejected')
      errors.push('SETUP_ONBOARDING_EGG_CATALOG_UNAVAILABLE');
    return {
      plugins,
      eggs: eggs.status === 'fulfilled' ? eggs.value : [],
      errors,
    };
  }

  private async eggCatalog(): Promise<SetupOnboardingCatalogItem[]> {
    const repository = await this.officialRepository();
    const preview = await this.eggSync.preview(repository.id);
    const installed = await this.db.egg.findMany({
      where: { repositoryId: repository.id },
      select: { key: true, version: true, isEnabled: true, manifest: true },
    });
    const latest = new Map<string, (typeof preview.entries)[number]>();
    for (const entry of preview.entries) {
      const prior = latest.get(entry.key);
      if (!prior || newerEggVersion(entry.version, prior.version))
        latest.set(entry.key, entry);
    }
    return [...latest.values()].map((entry) => {
      const existing = installed.find(
        (egg) => egg.key === entry.key && egg.version === entry.version,
      );
      const supported =
        ['NEW', 'EXISTS'].includes(entry.state) &&
        !!entry.manifest &&
        !!entry.sha256;
      const matching =
        !existing ||
        (entry.manifest &&
          eggDigest(existing.manifest) === eggDigest(entry.manifest));
      return {
        kind: 'egg',
        id: entry.key,
        name:
          entry.name ??
          (entry.manifest &&
          typeof entry.manifest === 'object' &&
          'name' in entry.manifest
            ? String(entry.manifest.name)
            : entry.key),
        version: entry.version,
        sha256: entry.sha256 ?? '0'.repeat(64),
        source: 'OFFICIAL',
        state:
          !supported || !matching
            ? 'UNAVAILABLE'
            : !existing
              ? 'AVAILABLE'
              : existing.isEnabled
                ? 'INSTALLED'
                : 'DISABLED',
        ...(!supported || !matching
          ? { reason: 'SETUP_ONBOARDING_EGG_UNSUPPORTED' }
          : {}),
      };
    });
  }

  async languageCandidate(
    input: SetupOnboardingItemInput,
  ): Promise<MarketplacePlugin> {
    const candidate = (
      await this.marketplace.getOfficialRegistry(true)
    ).plugins.find((plugin) => plugin.id === input.id);
    if (!candidate || !['language', 'theme'].includes(candidate.type))
      throw new NotFoundException('SETUP_ONBOARDING_ITEM_UNAVAILABLE');
    if (
      candidate.version !== input.version ||
      candidate.sha256.toLowerCase() !== input.sha256
    )
      throw new ConflictException('SETUP_ONBOARDING_CATALOG_CHANGED');
    if (!pluginHostCompatibility(candidate.compatibility).compatible)
      throw new ConflictException('SETUP_ONBOARDING_ITEM_INCOMPATIBLE');
    return candidate;
  }
}
