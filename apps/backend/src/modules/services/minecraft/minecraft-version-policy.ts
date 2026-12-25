import { BadRequestException } from '@nestjs/common';
import type {
  MinecraftVersionPolicy,
  MinecraftVersion,
  MinecraftVersionChannel,
} from '@shared/types';

export const MINECRAFT_CHANNELS: readonly MinecraftVersionChannel[] = [
  'release',
  'snapshot',
  'old_beta',
  'old_alpha',
];

export function validateMinecraftVersionPolicy(
  value: unknown,
): asserts value is MinecraftVersionPolicy {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Invalid Minecraft version policy');
  const policy = value as Record<string, unknown>;
  if (
    Object.keys(policy).some(
      (key) => !['channels', 'allowlist'].includes(key),
    ) ||
    !Array.isArray(policy.channels) ||
    !policy.channels.length ||
    policy.channels.length > 4 ||
    policy.channels.some(
      (channel) => !MINECRAFT_CHANNELS.some((allowed) => allowed === channel),
    ) ||
    new Set(policy.channels).size !== policy.channels.length ||
    !Array.isArray(policy.allowlist) ||
    policy.allowlist.length > 1000 ||
    policy.allowlist.some(
      (id) =>
        typeof id !== 'string' ||
        !/^[A-Za-z0-9_.+ -]{1,100}$/.test(id) ||
        id !== id.trim(),
    ) ||
    new Set(policy.allowlist).size !== policy.allowlist.length
  )
    throw new BadRequestException('Invalid Minecraft version policy');
}

export function filterMinecraftVersions(
  versions: MinecraftVersion[],
  policy: MinecraftVersionPolicy,
): MinecraftVersion[] {
  validateMinecraftVersionPolicy(policy);
  return versions.filter(
    (version) =>
      policy.channels.includes(version.channel) &&
      (!policy.allowlist.length || policy.allowlist.includes(version.id)),
  );
}
