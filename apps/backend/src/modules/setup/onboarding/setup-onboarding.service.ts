import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type {
  SetupOnboardingItemInput,
  SetupOnboardingItemOutcome,
  SetupOnboardingState,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { FunctionalPluginInstallerService } from '@/modules/plugins/functional/functional-plugin-installer.service';
import { nativePluginDefinition } from '@/modules/plugins/functional/native-plugin-registry';
import { supportsNativePluginVersion } from '@/modules/plugins/functional/native-plugin-version';
import { PluginInstallerService } from '@/modules/plugins/installation/plugin-installer.service';
import { PluginLifecycleService } from '@/modules/plugins/lifecycle/plugin-lifecycle.service';
import { PluginPackageDownloadService } from '@/modules/plugins/updates/catalog/plugin-package-download.service';
import { inspectPluginZip } from '@/modules/plugins/package/plugin-zip-reader';
import { assertPluginHostCompatibility } from '@/modules/plugins/sdk/plugin-host-compatibility';
import { EggsService } from '@/modules/eggs/eggs.service';
import { EggRepositorySyncService } from '@/modules/eggs/egg-repository-sync.service';
import { eggDigest } from '@/modules/eggs/catalog/egg-source';
import {
  OnboardingCatalogService,
  bundledPluginDigest,
} from './onboarding-catalog.service';
import { SetupOnboardingOwnerGuard } from './setup-onboarding-owner.guard';
import {
  MAX_ONBOARDING_RECEIPTS,
  ONBOARDING_LEASE_MS,
  onboardingItemInput,
  onboardingPreferences,
  record,
} from './onboarding.input';
import { effectiveOutcome, onboardingState } from './onboarding.state';

const sameSelection = (
  a: SetupOnboardingItemInput,
  b: SetupOnboardingItemInput,
) =>
  a.kind === b.kind &&
  a.id === b.id &&
  a.version === b.version &&
  a.sha256 === b.sha256;

@Injectable()
export class SetupOnboardingService {
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: OnboardingCatalogService,
    private readonly owners: SetupOnboardingOwnerGuard,
    private readonly nativeInstaller: FunctionalPluginInstallerService,
    private readonly packageInstaller: PluginInstallerService,
    private readonly lifecycle: PluginLifecycleService,
    private readonly downloads: PluginPackageDownloadService,
    private readonly eggSync: EggRepositorySyncService,
    private readonly eggs: EggsService,
  ) {}

  private async installation(
    db: Pick<Prisma.TransactionClient, 'panelInstallation'>,
  ) {
    try {
      const row = await db.panelInstallation.findUnique({
        where: { id: 1 },
        select: { onboarding: true },
      });
      if (!row) throw new NotFoundException('SETUP_ONBOARDING_UNAVAILABLE');
      return row.onboarding;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2021', 'P2022'].includes(error.code)
      )
        throw new ServiceUnavailableException('SETUP_ONBOARDING_UNAVAILABLE');
      throw error;
    }
  }
  async status(): Promise<SetupOnboardingState> {
    const state = onboardingState(await this.installation(this.db));
    return {
      ...state,
      items: state.items.map((item) => effectiveOutcome(item)),
    };
  }
  async getCatalog() {
    await this.status();
    return this.catalog.get();
  }

  private async locked<T>(
    work: (
      tx: Prisma.TransactionClient,
      state: SetupOnboardingState,
      raw: Record<string, unknown>,
    ) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PanelInstallation" WHERE id = 1 FOR UPDATE`;
      const raw = await this.installation(tx);
      const state = onboardingState(raw);
      state.items = state.items.map((item) => effectiveOutcome(item));
      return work(tx, state, record(raw) ? raw : {});
    });
  }
  private async save(
    tx: Prisma.TransactionClient,
    raw: Record<string, unknown>,
    state: SetupOnboardingState,
  ) {
    await tx.panelInstallation.update({
      where: { id: 1 },
      data: {
        onboarding: {
          ...raw,
          revision: 1,
          ...state,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }
  async preferences(actorId: number, body: unknown) {
    const preferences = onboardingPreferences(body);
    await this.owners.assertOwner(actorId);
    return this.locked(async (tx, state, raw) => {
      state.preferences = preferences;
      await this.save(tx, raw, state);
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SYSTEM_CONFIGURATION_UPDATED',
          targetType: 'PANEL',
          targetId: '1',
          metadata: {
            section: 'onboarding',
            onboardingEvent: 'PREFERENCES_UPDATED',
            plugins: preferences.plugins,
            eggs: preferences.eggs,
            smtp: preferences.smtp,
            mfa: preferences.mfa,
            officialAddons: preferences.officialAddons === true,
          },
        },
      });
      return state;
    });
  }
  async complete(actorId: number, body: unknown) {
    if (!record(body) || Object.keys(body).length)
      throw new BadRequestException('SETUP_ONBOARDING_INVALID_COMPLETION');
    await this.owners.assertOwner(actorId);
    return this.locked(async (tx, state, raw) => {
      if (state.items.some((item) => item.status === 'RUNNING'))
        throw new ConflictException('SETUP_ONBOARDING_OPERATION_ACTIVE');
      if (!state.completed) {
        state.completed = true;
        await this.save(tx, raw, state);
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'SYSTEM_CONFIGURATION_UPDATED',
            targetType: 'PANEL',
            targetId: '1',
            metadata: {
              section: 'onboarding',
              onboardingEvent: 'COMPLETED',
              succeeded: state.items.filter(
                (item) => item.status === 'SUCCEEDED',
              ).length,
              unresolved: state.items.filter(
                (item) => item.status !== 'SUCCEEDED',
              ).length,
            },
          },
        });
      }
      return state;
    });
  }

  async item(
    actorId: number,
    body: unknown,
  ): Promise<SetupOnboardingItemOutcome> {
    const input = onboardingItemInput(body);
    await this.owners.assertOwner(actorId);
    const claimed = await this.locked(async (tx, state, raw) => {
      const prior = state.items.find(
        (item) => item.requestId === input.requestId,
      );
      if (prior) {
        if (!sameSelection(prior, input))
          throw new ConflictException('SETUP_ONBOARDING_REQUEST_REUSED');
        return { fresh: false, outcome: prior };
      }
      if (state.completed)
        throw new ConflictException('SETUP_ONBOARDING_COMPLETED');
      const matching = state.items.filter(
        (item) => item.kind === input.kind && item.id === input.id,
      );
      if (matching.some((item) => ['RUNNING', 'UNKNOWN'].includes(item.status)))
        throw new ConflictException('SETUP_ONBOARDING_RESULT_REQUIRES_REVIEW');
      const done = matching.find(
        (item) => item.status === 'SUCCEEDED' && sameSelection(item, input),
      );
      if (done) return { fresh: false, outcome: done };
      if (state.items.length >= MAX_ONBOARDING_RECEIPTS)
        throw new ConflictException('SETUP_ONBOARDING_RECEIPT_LIMIT');
      if (state.items.filter((item) => item.status === 'RUNNING').length >= 2)
        throw new ConflictException('SETUP_ONBOARDING_BUSY');
      const now = Date.now();
      const outcome: SetupOnboardingItemOutcome = {
        ...input,
        status: 'RUNNING',
        startedAt: new Date(now).toISOString(),
        leaseExpiresAt: new Date(now + ONBOARDING_LEASE_MS).toISOString(),
      };
      state.items.push(outcome);
      await this.save(tx, raw, state);
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SYSTEM_CONFIGURATION_UPDATED',
          targetType: 'PANEL',
          targetId: '1',
          metadata: {
            section: 'onboarding',
            onboardingEvent: 'ITEM_STARTED',
            ...input,
          },
        },
      });
      return { fresh: true, outcome };
    });
    if (!claimed.fresh) return claimed.outcome;
    let mutationStarted = false;
    let outcome: SetupOnboardingItemOutcome;
    try {
      const apply =
        input.kind === 'plugin'
          ? await this.preparePlugin(actorId, input)
          : await this.prepareEgg(actorId, input);
      await this.owners.assertOwner(actorId);
      if (Date.now() >= Date.parse(claimed.outcome.leaseExpiresAt))
        throw new ConflictException('SETUP_ONBOARDING_LEASE_EXPIRED');
      mutationStarted = true;
      await apply();
      outcome = {
        ...claimed.outcome,
        status: 'SUCCEEDED',
        finishedAt: new Date().toISOString(),
      };
    } catch (error) {
      const code =
        error instanceof HttpException &&
        /^[A-Z][A-Z0-9_]{0,99}$/.test(error.message)
          ? error.message
          : 'SETUP_ONBOARDING_ITEM_FAILED';
      outcome = {
        ...claimed.outcome,
        status: mutationStarted ? 'UNKNOWN' : 'FAILED',
        finishedAt: new Date().toISOString(),
        errorCode: mutationStarted ? 'SETUP_ONBOARDING_RESULT_UNKNOWN' : code,
      };
    }
    // If acknowledgement of either action or receipt persistence is lost, the durable claim prevents replay.
    return this.locked(async (tx, state, raw) => {
      const index = state.items.findIndex(
        (item) => item.requestId === input.requestId,
      );
      if (index < 0) throw new ConflictException('SETUP_ONBOARDING_CLAIM_LOST');
      if (state.items[index].status !== 'RUNNING') return state.items[index];
      state.items[index] = outcome;
      await this.save(tx, raw, state);
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SYSTEM_CONFIGURATION_UPDATED',
          targetType: 'PANEL',
          targetId: '1',
          metadata: {
            section: 'onboarding',
            onboardingEvent: 'ITEM_FINISHED',
            ...input,
            status: outcome.status,
            ...(outcome.errorCode ? { errorCode: outcome.errorCode } : {}),
          },
        },
      });
      return outcome;
    });
  }

  private async preparePlugin(
    actorId: number,
    input: SetupOnboardingItemInput,
  ): Promise<() => Promise<unknown>> {
    const native = nativePluginDefinition(input.id);
    if (native) {
      if (
        input.version !== native.manifest.version ||
        input.sha256 !== bundledPluginDigest(native.manifest)
      )
        throw new ConflictException('SETUP_ONBOARDING_CATALOG_CHANGED');
      assertPluginHostCompatibility(native.manifest.compatibility);
      const installed = await this.db.plugin.findUnique({
        where: { id: input.id },
      });
      if (!installed)
        return () => this.nativeInstaller.install(input.id, actorId, input.id);
      if (
        installed.type !== 'INTEGRATION' ||
        installed.storagePath !== `native/${input.id}` ||
        !supportsNativePluginVersion(native.manifest, installed.version)
      )
        throw new ConflictException('SETUP_ONBOARDING_MANAGE_EXISTING_PLUGIN');
      if (installed.status === 'INSTALLED') return () => Promise.resolve();
      if (installed.status !== 'DISABLED')
        throw new ConflictException('SETUP_ONBOARDING_OPERATION_ACTIVE');
      return () =>
        this.lifecycle.enable(input.id, actorId, {
          version: installed.version,
          storagePath: installed.storagePath,
        });
    }
    const candidate = await this.catalog.languageCandidate(input);
    const archive = await this.downloads.download(candidate.downloadUrl);
    if (createHash('sha256').update(archive).digest('hex') !== input.sha256)
      throw new ConflictException('SETUP_ONBOARDING_PACKAGE_CHANGED');
    const { manifest } = await inspectPluginZip(archive);
    if (
      manifest.id !== input.id ||
      manifest.version !== input.version ||
      manifest.type !== candidate.type
    )
      throw new ConflictException('SETUP_ONBOARDING_PACKAGE_MISMATCH');
    assertPluginHostCompatibility(manifest.compatibility);
    const installed = await this.db.plugin.findUnique({
      where: { id: input.id },
    });
    if (!installed)
      return () => this.packageInstaller.installLanguagePackage(archive);
    if (
      installed.type !== manifest.type.toUpperCase() ||
      installed.version !== input.version ||
      installed.storagePath.startsWith('native/')
    )
      throw new ConflictException('SETUP_ONBOARDING_MANAGE_EXISTING_PLUGIN');
    if (installed.status === 'INSTALLED') return () => Promise.resolve();
    if (installed.status !== 'DISABLED')
      throw new ConflictException('SETUP_ONBOARDING_OPERATION_ACTIVE');
    return () =>
      this.lifecycle.enable(input.id, actorId, {
        version: installed.version,
        storagePath: installed.storagePath,
      });
  }

  private async prepareEgg(
    actorId: number,
    input: SetupOnboardingItemInput,
  ): Promise<() => Promise<unknown>> {
    const repository = await this.catalog.officialRepository();
    const preview = await this.eggSync.preview(repository.id);
    const entry = preview.entries.find(
      (egg) => egg.key === input.id && egg.version === input.version,
    );
    if (!entry || !entry.manifest || !['NEW', 'EXISTS'].includes(entry.state))
      throw new ConflictException('SETUP_ONBOARDING_ITEM_UNAVAILABLE');
    if (entry.sha256 !== input.sha256)
      throw new ConflictException('SETUP_ONBOARDING_CATALOG_CHANGED');
    return async () => {
      await this.eggSync.sync(
        actorId,
        repository.id,
        [entry.path],
        preview.digest,
        false,
        false,
      );
      const imported = await this.db.egg.findFirst({
        where: {
          repositoryId: repository.id,
          key: input.id,
          version: input.version,
        },
      });
      if (
        !imported ||
        eggDigest(imported.manifest) !== eggDigest(entry.manifest)
      )
        throw new ConflictException('SETUP_ONBOARDING_EGG_CONTENT_CHANGED');
      if (!imported.isEnabled)
        await this.eggs.setEggStatus(actorId, imported.id, true);
    };
  }
}
