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

interface BrandingRow {
  shortName?: string | null;
  loginBackgroundHash?: string | null;
  loginBackgroundDim?: number;
  footerLinks?: unknown;
  panelName: string;
  logoHash: string | null;
  iconHash: string | null;
  updatedAt: Date;
}
const selection = {
  shortName: true,
  loginBackgroundHash: true,
  loginBackgroundDim: true,
  footerLinks: true,
  panelName: true,
  logoHash: true,
  iconHash: true,
  updatedAt: true,
} as const;
const schemaMissing = (error: unknown) =>
  !!error &&
  typeof error === 'object' &&
  'code' in error &&
  ['P2021', 'P2022'].includes(String(error.code));

function present(row: BrandingRow | null): PanelBranding {
  if (!row) return { ...DEFAULT_PANEL_BRANDING };
  return {
    shortName: row.shortName ?? null,
    loginBackgroundHash: row.loginBackgroundHash ?? null,
    loginBackgroundUrl: row.loginBackgroundHash
      ? `/branding/assets/background/${row.loginBackgroundHash}`
      : null,
    loginBackgroundDim: row.loginBackgroundDim ?? 65,
    footerLinks: normalizePanelFooterLinks(row.footerLinks ?? []) ?? [],
    panelName: row.panelName,
    logoHash: row.logoHash,
    iconHash: row.iconHash,
    logoUrl: row.logoHash ? `/branding/assets/logo/${row.logoHash}` : null,
    iconUrl: row.iconHash ? `/branding/assets/icon/${row.iconHash}` : null,
    showPoweredBy:
      row.panelName.toLowerCase() !== DEFAULT_PANEL_NAME.toLowerCase(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function snapshot(row: BrandingRow | null) {
  const value = present(row);
  return {
    ...value,
    footerLinks: value.footerLinks.map((link) => ({ ...link })),
  };
}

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

  async update(input: unknown, actorId: number): Promise<PanelBranding> {
    const data = brandingInput(input);
    if (data.logoHash) await this.assets.assertExists('logo', data.logoHash);
    if (data.iconHash) await this.assets.assertExists('icon', data.iconHash);
    if (data.loginBackgroundHash)
      await this.assets.assertExists('background', data.loginBackgroundHash);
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
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'PANEL_BRANDING_CHANGED',
            targetType: 'PANEL_SETTING',
            targetId: 'branding',
            metadata: {
              previous: snapshot(previous),
              next: snapshot(row),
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
