import {
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  PanelBrandingCleanupResult,
  PanelBrandingStorageOverview,
} from '@shared/types';
import { BrandingAssetStore } from '../branding-asset.store';
import { randomUUID } from 'node:crypto';
import { brandingProtectedAssetReferences } from '../../history/branding-history.references';

@Injectable()
export class BrandingStorageService {
  private generation = 0;
  private cached?: {
    value: PanelBrandingStorageOverview;
    until: number;
    revision: number;
    generation: number;
  };
  private pending?: {
    promise: Promise<PanelBrandingStorageOverview>;
    revision: number;
    generation: number;
  };
  constructor(private readonly assets: BrandingAssetStore) {}

  private schemaError(
    error: unknown,
    fallback = 'BRANDING_STORAGE_UNAVAILABLE',
  ): never {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      ['P2021', 'P2022'].includes(String(error.code))
    ) {
      throw new ServiceUnavailableException('BRANDING_MIGRATION_REQUIRED');
    }
    if (error instanceof HttpException) throw error;
    throw new ServiceUnavailableException(fallback);
  }

  async overview(): Promise<PanelBrandingStorageOverview> {
    const revision = this.assets.storageRevision;
    const generation = this.generation;
    if (
      this.cached &&
      this.cached.until > Date.now() &&
      this.cached.revision === revision &&
      this.cached.generation === generation
    )
      return this.cached.value;
    if (
      this.pending?.revision === revision &&
      this.pending.generation === generation
    )
      return this.pending.promise;
    const promise = this.assets
      .withStorageLock(async (tx) => {
        const references = await brandingProtectedAssetReferences(tx);
        return this.assets.storageOverview(references);
      })
      .then((value) => {
        if (
          this.generation === generation &&
          this.assets.storageRevision === revision
        )
          this.cached = {
            value,
            until: Date.now() + 10_000,
            revision,
            generation,
          };
        return value;
      })
      .catch((error: unknown) => this.schemaError(error))
      .finally(() => {
        if (this.pending?.promise === promise) this.pending = undefined;
      });
    this.pending = { promise, revision, generation };
    return promise;
  }

  async cleanup(actorId: number): Promise<PanelBrandingCleanupResult> {
    this.generation += 1;
    this.cached = undefined;
    let committedIntent: string | undefined;
    try {
      const cleanupId = randomUUID();
      // Filesystem changes cannot roll back with PostgreSQL. Commit a durable intent first.
      await this.assets.withStorageLock(async (tx) => {
        const references = await brandingProtectedAssetReferences(tx);
        const plan = await this.assets.storageOverview(references);
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PANEL_BRANDING_STORAGE_CLEANUP_REQUESTED',
            targetType: 'PANEL_SETTING',
            targetId: 'branding-storage',
            metadata: {
              cleanupId,
              plannedCount: plan.reclaimableCount,
              plannedBytes: plan.reclaimableBytes,
            },
          },
        });
      });
      committedIntent = cleanupId;
      return await this.assets.withStorageLock(async (tx) => {
        // All historical snapshots remain restorable: pagination/retention never narrows this set.
        // Re-read after the intent commit: another administrator may have saved a reference meanwhile.
        const references = await brandingProtectedAssetReferences(tx);
        const result = await this.assets.cleanupStorage(references);
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PANEL_BRANDING_STORAGE_CLEANED',
            targetType: 'PANEL_SETTING',
            targetId: 'branding-storage',
            metadata: {
              cleanupId,
              deletedCount: result.deletedCount,
              deletedBytes: result.deletedBytes,
            },
          },
        });
        return result;
      });
    } catch (error) {
      if (committedIntent) {
        const cleanupId = committedIntent;
        try {
          await this.assets.withStorageLock(async (tx) => {
            await tx.adminAuditLog.create({
              data: {
                actorId,
                action: 'PANEL_BRANDING_STORAGE_CLEANUP_FAILED',
                targetType: 'PANEL_SETTING',
                targetId: 'branding-storage',
                // Never invent deleted counts when a filesystem/audit/commit result is uncertain.
                metadata: {
                  cleanupId,
                  errorCode: 'BRANDING_STORAGE_CLEANUP_FAILED',
                },
              },
            });
          });
        } catch {
          // The committed request remains auditable even if result logging is unavailable.
        }
      }
      return this.schemaError(error, 'BRANDING_STORAGE_CLEANUP_FAILED');
    } finally {
      this.generation += 1;
      this.cached = undefined;
    }
  }
}
