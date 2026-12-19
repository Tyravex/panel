import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  minecraftExtensionSupport,
  type MinecraftExtensionKind,
  type MinecraftExtensionSort,
} from '@shared/types';

export const extensionIdentifier = /^[A-Za-z0-9_-]{1,96}$/;
export interface ExtensionCatalogOptions {
  kind?: MinecraftExtensionKind;
  offset?: number;
  sort?: MinecraftExtensionSort;
}
/** A catalog query never selects another engine or another Minecraft version. */
export function catalogOptions(
  engine: string,
  input: ExtensionCatalogOptions = {},
) {
  const support = minecraftExtensionSupport(engine);
  if (!support) throw new ConflictException('MC_EXTENSION_ENGINE_REQUIRED');
  const kind = input.kind ?? support.kind;
  if (kind !== support.kind && !(kind === 'modpack' && support.modpacks))
    throw new ConflictException('MC_EXTENSION_INCOMPATIBLE');
  const offset = input.offset ?? 0;
  const sort = input.sort ?? 'relevance';
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > 2000 ||
    !['relevance', 'downloads', 'newest', 'updated'].includes(sort)
  )
    throw new BadRequestException('MC_INVALID_REQUEST');
  return { kind, offset, sort, loaders: support.loaders };
}
export function extensionIcon(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      url.hostname === 'cdn.modrinth.com' &&
      !url.port &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
