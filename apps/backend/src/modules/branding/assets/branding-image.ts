import { BadRequestException } from '@nestjs/common';
import {
  PANEL_BRANDING_UPLOAD_LIMIT,
  type PanelBrandingAssetKind,
} from '@shared/types';
import sharp from 'sharp';

export const NORMALIZED_BRANDING_LIMIT = 1024 * 1024;

export async function normalizeBrandingImage(
  input: unknown,
  kind: PanelBrandingAssetKind,
): Promise<Buffer> {
  if (
    !Buffer.isBuffer(input) ||
    !input.length ||
    input.length > PANEL_BRANDING_UPLOAD_LIMIT
  ) {
    throw new BadRequestException('INVALID_BRANDING_IMAGE');
  }
  try {
    const image = sharp(input, {
      limitInputPixels: 16_000_000,
      failOn: 'warning',
    });
    const metadata = await image.metadata();
    if (
      !['png', 'jpeg', 'webp'].includes(metadata.format ?? '') ||
      (metadata.pages ?? 1) !== 1
    ) {
      throw new Error('Unsupported branding image');
    }
    const output =
      kind === 'icon'
        ? await image
            .rotate()
            .resize(512, 512, { fit: 'contain', background: '#00000000' })
            .png()
            .toBuffer()
        : await image
            .rotate()
            .resize({
              width: kind === 'background' ? 2560 : 1200,
              height: kind === 'background' ? 1440 : 400,
              fit: 'inside',
              withoutEnlargement: true,
            })
            .webp({ quality: 90 })
            .toBuffer();
    if (output.length > NORMALIZED_BRANDING_LIMIT)
      throw new Error('Branding image exceeds normalized limit');
    return output;
  } catch {
    throw new BadRequestException('INVALID_BRANDING_IMAGE');
  }
}
