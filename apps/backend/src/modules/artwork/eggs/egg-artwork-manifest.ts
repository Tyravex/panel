import { BadRequestException } from '@nestjs/common';
import type { EggArtwork } from '@shared/types';

export function validateEggArtwork(
  value: unknown,
): asserts value is EggArtwork {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('INVALID_EGG_ARTWORK');
  const fields = value as Record<string, unknown>;
  if (
    !Object.keys(fields).length ||
    Object.keys(fields).some((key) => !['banner', 'icon'].includes(key))
  )
    throw new BadRequestException('INVALID_EGG_ARTWORK');
  for (const image of Object.values(fields)) {
    if (!image || typeof image !== 'object' || Array.isArray(image))
      throw new BadRequestException('INVALID_EGG_ARTWORK');
    const ref = image as Record<string, unknown>;
    if (
      Object.keys(ref).length !== 2 ||
      Object.keys(ref).some((key) => !['path', 'sha256'].includes(key)) ||
      typeof ref.path !== 'string' ||
      ref.path.length > 300 ||
      !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:png|jpe?g|webp)$/.test(
        ref.path,
      ) ||
      ref.path.split('/').some((part) => part === '.' || part === '..') ||
      typeof ref.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(ref.sha256)
    )
      throw new BadRequestException('INVALID_EGG_ARTWORK');
  }
}

export function pinnedArtworkUrl(provenance: unknown, path: string): string {
  const source = provenance as { url?: unknown; commit?: unknown } | null;
  if (
    typeof source?.url !== 'string' ||
    typeof source.commit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(source.commit)
  )
    throw new BadRequestException('EGG_ARTWORK_PIN_REQUIRED');
  let url: URL;
  try {
    url = new URL(source.url);
  } catch {
    throw new BadRequestException('EGG_ARTWORK_PIN_REQUIRED');
  }
  const segments = url.pathname.split('/').filter(Boolean);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'raw.githubusercontent.com' ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    segments.length < 4 ||
    !segments.slice(0, 2).every((value) => /^[A-Za-z0-9_.-]+$/.test(value)) ||
    segments[2] !== source.commit
  )
    throw new BadRequestException('EGG_ARTWORK_PIN_REQUIRED');
  return `https://raw.githubusercontent.com/${segments[0]}/${segments[1]}/${source.commit}/${path}`;
}
