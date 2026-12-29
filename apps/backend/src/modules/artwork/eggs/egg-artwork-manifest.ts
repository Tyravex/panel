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
    Object.keys(fields).some(
      (key) => !['banner', 'icon', 'icons', 'banners'].includes(key),
    )
  )
    throw new BadRequestException('INVALID_EGG_ARTWORK');
  for (const kind of ['banner', 'icon']) {
    if (fields[kind] !== undefined) validateImage(fields[kind]);
  }
  for (const [kind, maximum] of [
    ['icons', 32],
    ['banners', 8],
  ] as const) {
    const gallery = fields[kind];
    if (gallery === undefined) continue;
    if (
      !Array.isArray(gallery) ||
      gallery.length < 1 ||
      gallery.length > maximum
    )
      throw new BadRequestException('INVALID_EGG_ARTWORK');
    const ids = new Set<string>();
    for (const item of gallery) {
      if (!item || typeof item !== 'object' || Array.isArray(item))
        throw new BadRequestException('INVALID_EGG_ARTWORK');
      const entry = item as Record<string, unknown>;
      if (
        Object.keys(entry).length !== 3 ||
        Object.keys(entry).some(
          (key) => !['id', 'name', 'image'].includes(key),
        ) ||
        typeof entry.id !== 'string' ||
        !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(entry.id) ||
        ids.has(entry.id) ||
        typeof entry.name !== 'string' ||
        !entry.name.trim() ||
        entry.name.length > 100 ||
        [...entry.name].some(
          (character) =>
            character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
        )
      )
        throw new BadRequestException('INVALID_EGG_ARTWORK');
      ids.add(entry.id);
      validateImage(entry.image);
    }
  }
}

function validateImage(image: unknown) {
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
