import { BadRequestException } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import {
  type NativeArchiveRecipe,
  type SteamGameRecipe,
  type EggNetwork,
  VALHEIM_RUNTIME_IMAGE,
  type EggManifest,
} from '@shared/types';
import { fields, record, text } from '../egg-catalog-options';
import { matchesCompiledProfiles } from './compiled-profile-compatibility';

/** Catalog metadata selects a reviewed built-in recipe; it cannot supply executable installer code. */
export function adaptCompiledGame(
  raw: Record<string, unknown>,
  recipe: NativeArchiveRecipe | SteamGameRecipe,
  provisioning: Record<string, unknown>,
  network: EggNetwork,
  installMode: 'native-archive' | 'steamcmd',
  startupMode: 'native-game' | 'steam-game',
): EggManifest {
  fields(raw, [
    'schemaVersion',
    'metadata',
    'runtime',
    'source',
    'network',
    'storage',
    'lifecycle',
    'variables',
    'artwork',
    'provisioning',
    'profiles',
  ]);
  if (
    !record(raw.metadata) ||
    !text(raw.metadata.id, 100) ||
    !text(raw.metadata.name, 100) ||
    !text(raw.metadata.version, 40) ||
    typeof raw.metadata.description !== 'string' ||
    raw.metadata.category !== 'games'
  )
    throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  if (
    raw.metadata.id !== recipe.eggKey ||
    !isDeepStrictEqual(raw.runtime, {
      reference: VALHEIM_RUNTIME_IMAGE,
      workingDirectory: '/app',
    }) ||
    !isDeepStrictEqual(raw.source, { kind: 'none' }) ||
    !isDeepStrictEqual(raw.provisioning, provisioning) ||
    !isDeepStrictEqual(raw.network, {
      ports: recipe.ports.map(({ name, protocol, containerPort }) => ({
        name,
        protocol,
        containerPort,
      })),
    }) ||
    !isDeepStrictEqual(raw.storage, {
      mounts: [{ name: recipe.id + '-data', containerPath: '/app' }],
    }) ||
    !isDeepStrictEqual(raw.lifecycle, {
      start: { executable: recipe.binary, args: recipe.args },
    }) ||
    !isDeepStrictEqual(
      raw.variables,
      recipe.variables.map((v) => ({
        name: v.name,
        type: v.secret ? 'secret' : 'string',
        required: v.required ?? false,
      })),
    )
  )
    throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  const compiledProfiles = 'profiles' in recipe ? (recipe.profiles ?? []) : [];
  if (!matchesCompiledProfiles(recipe.id, raw.profiles ?? [], compiledProfiles))
    throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  const profiles = compiledProfiles.slice(
    0,
    (raw.profiles as unknown[] | undefined)?.length ?? 0,
  );
  return {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: recipe.eggKey,
    name: raw.metadata.name,
    version: raw.metadata.version,
    description: raw.metadata.description,
    category: 'server',
    runtime: { image: VALHEIM_RUNTIME_IMAGE, startup: startupMode },
    resources: {
      memoryMb: recipe.memoryMb,
      cpuPercent: 100,
      diskMb: recipe.diskMb,
    },
    variables: recipe.variables.map((v) => ({
      name: v.name,
      required: v.required ?? false,
      secret: v.secret,
    })),
    network,
    catalog: {
      contractVersion: 2,
      workingDirectory: '/app',
      install: { mode: installMode, packageManager: 'none' },
      startup: { mode: startupMode, entrypoint: recipe.binary },
      versions: [],
      profiles: profiles.map((profile) => ({
        ...profile,
        startup: { mode: startupMode, entrypoint: recipe.binary },
      })),
      ...(profiles.length
        ? { gameRecipe: recipe.id, defaultProfile: profiles[0].id }
        : {}),
    },
    ...(raw.artwork ? { artwork: raw.artwork } : {}),
  };
}
