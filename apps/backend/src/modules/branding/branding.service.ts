import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  DEFAULT_PANEL_BRANDING,
  DEFAULT_PANEL_NAME,
  createDefaultPanelFooterLinks,
  normalizePanelFooterLinks,
  type PanelBranding,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { isDeepStrictEqual } from 'node:util';
import { BrandingAssetStore } from './assets/branding-asset.store';
import { brandingInput } from './branding.input';
import {
  brandingSelection as selection,
  presentBranding as present,
  brandingSnapshot as snapshot,
} from './branding-presentation';
import { recordBrandingHistory } from './history/branding-history.writer';
const schemaMissing = (error: unknown) =>
  !!error &&
  typeof error === 'object' &&
  'code' in error &&
  ['P2021', 'P2022'].includes(String(error.code));

@Injectable()
export class BrandingService {
  private cached?: { value: PanelBranding; until: number };
  private pending?: Promise<PanelBranding>;
  private revision = 0;
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: BrandingAssetStore,
  ) {}

  private async read(allowLegacy = false): Promise<PanelBranding> {
    try {
      return present(
        await this.prisma.panelBrandingSettings.findUnique({
          where: { id: 1 },
          select: selection,
        }),
      );
    } catch (error) {
      if (
        allowLegacy &&
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2022'
      ) {
        return present(
          await this.prisma.panelBrandingSettings.findUnique({
            where: { id: 1 },
            select: {
              panelName: true,
              logoHash: true,
              iconHash: true,
              updatedAt: true,
            },
          }),
        );
      }
      throw error;
    }
  }

  async publicSettings(): Promise<PanelBranding> {
    if (this.cached && this.cached.until > Date.now()) return this.cached.value;
    if (this.pending) return this.pending;
    const revision = this.revision;
    const pending = this.read(true)
      .catch((error: unknown) => {
        // Keep login usable while the new optional settings migration is pending.
        if (schemaMissing(error)) return { ...DEFAULT_PANEL_BRANDING };
        throw error;
      })
      .then((value) => {
        if (revision === this.revision)
          this.cached = { value, until: Date.now() + 30_000 };
        return value;
      });
    this.pending = pending;
    try {
      return await pending;
    } finally {
      if (this.pending === pending) this.pending = undefined;
    }
  }

  async adminSettings(): Promise<PanelBranding> {
    try {
      return await this.read();
    } catch (error) {
      if (schemaMissing(error))
        throw new ServiceUnavailableException('BRANDING_MIGRATION_REQUIRED');
      throw error;
    }
  }

  async update(
    input: unknown,
    actorId: number,
    restoredFromId?: string,
  ): Promise<PanelBranding> {
    const data = brandingInput(input);
    try {
      const value = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847201, 6)::text`;
        const previous = await tx.panelBrandingSettings.findUnique({
          where: { id: 1 },
          select: selection,
        });
        if (
          (previous?.updatedAt.toISOString() ?? null) !== data.expectedUpdatedAt
        ) {
          throw new ConflictException('BRANDING_SETTINGS_CHANGED');
        }
        // Validate references while cleanup holds the same lock, closing a save/GC race.
        if (data.logoHash)
          await this.assets.assertExists('logo', data.logoHash);
        if (data.iconHash)
          await this.assets.assertExists('icon', data.iconHash);
        if (data.loginBackgroundHash)
          await this.assets.assertExists(
            'background',
            data.loginBackgroundHash,
          );
        const next = {
          shortName:
            data.shortName === undefined
              ? previous
                ? (previous.shortName ?? null)
                : data.panelName === DEFAULT_PANEL_NAME
                  ? DEFAULT_PANEL_NAME
                  : null
              : data.shortName,
          loginBackgroundHash:
            data.loginBackgroundHash === undefined
              ? (previous?.loginBackgroundHash ?? null)
              : data.loginBackgroundHash,
          loginBackgroundDim:
            data.loginBackgroundDim ?? previous?.loginBackgroundDim ?? 65,
          footerLinks: (
            data.footerLinks ??
            (previous
              ? normalizePanelFooterLinks(previous.footerLinks ?? [])
              : createDefaultPanelFooterLinks()) ??
            []
          ).map((link) => ({ ...link })),
          panelName: data.panelName,
          logoHash: data.logoHash,
          iconHash: data.iconHash,
        };
        if (
          previous &&
          previous.panelName === next.panelName &&
          (previous.shortName ?? null) === next.shortName &&
          (previous.loginBackgroundHash ?? null) === next.loginBackgroundHash &&
          (previous.loginBackgroundDim ?? 65) === next.loginBackgroundDim &&
          isDeepStrictEqual(previous.footerLinks ?? [], next.footerLinks) &&
          previous.logoHash === next.logoHash &&
          previous.iconHash === next.iconHash
        ) {
          return present(previous);
        }
        // Keep the concurrency token monotonic even when two writes share a millisecond.
        const updatedAt = new Date(
          Math.max(Date.now(), (previous?.updatedAt.getTime() ?? 0) + 1),
        );
        const row = await tx.panelBrandingSettings.upsert({
          where: { id: 1 },
          create: { id: 1, ...next, updatedAt },
          update: { ...next, updatedAt },
          select: selection,
        });
        await recordBrandingHistory(tx, previous, row, actorId, restoredFromId);
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PANEL_BRANDING_CHANGED',
            targetType: 'PANEL_SETTING',
            targetId: 'branding',
            metadata: {
              previous: snapshot(previous),
              next: snapshot(row),
              ...(restoredFromId ? { restoredFromId } : {}),
            },
          },
        });
        return present(row);
      });
      this.revision += 1;
      this.pending = undefined;
      this.cached = { value, until: Date.now() + 30_000 };
      return value;
    } catch (error) {
      if (schemaMissing(error))
        throw new ServiceUnavailableException('BRANDING_MIGRATION_REQUIRED');
      throw error;
    }
  }
}
