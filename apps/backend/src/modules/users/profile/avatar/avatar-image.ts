import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
export const AVATAR_UPLOAD_LIMIT = 5 * 1024 * 1024;
export async function normalizeAvatar(input: unknown): Promise<string> {
  if (
    !Buffer.isBuffer(input) ||
    !input.length ||
    input.length > AVATAR_UPLOAD_LIMIT
  )
    throw new BadRequestException('INVALID_AVATAR');
  try {
    const image = sharp(input, {
      limitInputPixels: 16000000,
      failOn: 'warning',
    });
    const metadata = await image.metadata();
    if (
      !['png', 'jpeg', 'webp'].includes(metadata.format ?? '') ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error('Unsupported image');
    const result = await image
      .rotate()
      .resize(256, 256, { fit: 'cover' })
      .webp({ quality: 80 })
      .toBuffer();
    if (result.length > 96 * 1024) throw new Error('Image too large');
    return `data:image/webp;base64,${result.toString('base64')}`;
  } catch {
    throw new BadRequestException('INVALID_AVATAR');
  }
}
