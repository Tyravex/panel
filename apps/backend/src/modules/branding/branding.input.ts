import { BadRequestException } from '@nestjs/common';
import { normalizePanelFooterLinks } from '@shared/types';
import type {
  PanelBrandingAssetKind,
  UpdatePanelBranding,
} from '@shared/types';

export function brandingKind(value: string): PanelBrandingAssetKind {
  if (value !== 'logo' && value !== 'icon' && value !== 'background')
    throw new BadRequestException('INVALID_BRANDING_ASSET');
  return value;
}

export function brandingHash(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) {
    throw new BadRequestException('INVALID_BRANDING_ASSET');
  }
  return value;
}

export function brandingInput(value: unknown): UpdatePanelBranding {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('INVALID_BRANDING_SETTINGS');
  }
  const body = value as Record<string, unknown>;
  const fields = ['panelName', 'logoHash', 'iconHash', 'expectedUpdatedAt'];
  const optional = [
    'shortName',
    'loginBackgroundHash',
    'loginBackgroundDim',
    'footerLinks',
  ];
  if (
    Object.keys(body).some((key) => ![...fields, ...optional].includes(key)) ||
    fields.some((key) => !Object.prototype.hasOwnProperty.call(body, key))
  ) {
    throw new BadRequestException('INVALID_BRANDING_SETTINGS');
  }
  if (typeof body.panelName !== 'string')
    throw new BadRequestException('INVALID_PANEL_NAME');
  const panelName = body.panelName.normalize('NFC').trim().replace(/ +/g, ' ');
  if (
    !panelName ||
    panelName.length > 60 ||
    /[\p{Cc}\p{Cf}<>]/u.test(panelName)
  ) {
    throw new BadRequestException('INVALID_PANEL_NAME');
  }
  if (
    body.expectedUpdatedAt !== null &&
    (typeof body.expectedUpdatedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(
        body.expectedUpdatedAt,
      ) ||
      !Number.isFinite(Date.parse(body.expectedUpdatedAt)))
  )
    throw new BadRequestException('INVALID_BRANDING_SETTINGS');

  const extra: Partial<UpdatePanelBranding> = {};
  if (body.shortName !== undefined) {
    if (body.shortName !== null && typeof body.shortName !== 'string')
      throw new BadRequestException('INVALID_SHORT_NAME');
    const shortName =
      typeof body.shortName === 'string'
        ? body.shortName.normalize('NFC').trim().replace(/ +/g, ' ')
        : '';
    if (shortName.length > 24 || /[\p{Cc}\p{Cf}<>]/u.test(shortName))
      throw new BadRequestException('INVALID_SHORT_NAME');
    extra.shortName = shortName || null;
  }
  if (body.loginBackgroundHash !== undefined)
    extra.loginBackgroundHash =
      body.loginBackgroundHash === null
        ? null
        : brandingHash(body.loginBackgroundHash);
  if (body.loginBackgroundDim !== undefined) {
    if (
      !Number.isInteger(body.loginBackgroundDim) ||
      (body.loginBackgroundDim as number) < 0 ||
      (body.loginBackgroundDim as number) > 90
    )
      throw new BadRequestException('INVALID_BRANDING_DIM');
    extra.loginBackgroundDim = body.loginBackgroundDim as number;
  }
  if (body.footerLinks !== undefined) {
    const links = normalizePanelFooterLinks(body.footerLinks);
    if (!links) throw new BadRequestException('INVALID_BRANDING_LINKS');
    extra.footerLinks = links;
  }
  return {
    ...extra,
    panelName,
    logoHash: body.logoHash === null ? null : brandingHash(body.logoHash),
    iconHash: body.iconHash === null ? null : brandingHash(body.iconHash),
    expectedUpdatedAt: body.expectedUpdatedAt as string | null,
  };
}
