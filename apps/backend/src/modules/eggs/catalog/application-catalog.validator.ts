import { BadRequestException } from '@nestjs/common';
import type { EggApplicationListing } from '@shared/types';
import { fields, text } from './egg-catalog-options';

export function validateApplicationCatalog(
  raw: unknown,
): EggApplicationListing[] {
  fields(raw, ['schemaVersion', 'applications']);
  if (
    raw.schemaVersion !== 1 ||
    !Array.isArray(raw.applications) ||
    raw.applications.length > 128
  )
    throw new BadRequestException('Invalid application catalog');
  const ids = new Set<string>();
  for (const item of raw.applications) {
    fields(item, [
      'id',
      'name',
      'platform',
      'runtime',
      'status',
      'upstreamUrl',
      'description',
      'requirements',
      'eggKey',
      'profileId',
    ]);
    if (
      !text(item.id, 64) ||
      !/^[a-z][a-z0-9-]*$/.test(item.id) ||
      ids.has(item.id) ||
      !text(item.name, 100) ||
      !['discord', 'twitch', 'teamspeak'].includes(String(item.platform)) ||
      !['nodejs', 'python', 'go', 'rust', 'java', 'native'].includes(
        String(item.runtime),
      ) ||
      !['INSTALLABLE', 'PREVIEW'].includes(String(item.status)) ||
      !text(item.description, 1000) ||
      !text(item.upstreamUrl, 255) ||
      !Array.isArray(item.requirements) ||
      item.requirements.length > 12 ||
      !item.requirements.every((value) => text(value, 500))
    )
      throw new BadRequestException('Invalid application entry');
    let url: URL;
    try {
      url = new URL(item.upstreamUrl);
    } catch {
      throw new BadRequestException('Invalid application upstream URL');
    }
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.port
    )
      throw new BadRequestException('Invalid application upstream URL');
    if (
      (item.eggKey !== undefined &&
        (!text(item.eggKey, 100) ||
          !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(item.eggKey))) ||
      (item.profileId !== undefined &&
        (!text(item.profileId, 64) ||
          !/^[a-z][a-z0-9-]*$/.test(item.profileId))) ||
      (item.status === 'INSTALLABLE' && (!item.eggKey || !item.profileId)) ||
      (item.status === 'PREVIEW' && item.requirements.length === 0)
    )
      throw new BadRequestException('Invalid application installation target');
    ids.add(item.id);
  }
  return raw.applications as EggApplicationListing[];
}
