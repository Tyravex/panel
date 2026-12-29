import { BadRequestException } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import {
  steamGameRecipe,
  steamGameNetwork,
  VALHEIM_RUNTIME_IMAGE,
  type EggManifest,
} from '@shared/types';
import { fields, record, text } from '../egg-catalog-options';

/** Catalog metadata selects a reviewed built-in recipe; it cannot supply executable installer code. */
export function adaptSteamGame(raw: Record<string, unknown>): EggManifest {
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
  const recipe = steamGameRecipe(raw.metadata.id);
  if (
    !recipe ||
    !isDeepStrictEqual(raw.runtime, {
      reference: VALHEIM_RUNTIME_IMAGE,
      workingDirectory: '/app',
    }) ||
    !isDeepStrictEqual(raw.source, { kind: 'none' }) ||
    !isDeepStrictEqual(raw.provisioning, {
      kind: 'steamcmd',
      game: recipe.id,
      appId: recipe.appId,
      login: 'anonymous',
      branch: 'public',
      platform: 'linux',
      architecture: 'amd64',
      ...(recipe.stopCommand ? { stopCommand: recipe.stopCommand } : {}),
      ...(recipe.terminal ? { terminal: true } : {}),
      stopSignal: recipe.stopSignal,
      stopTimeoutSeconds: recipe.stopTimeoutSeconds,
    }) ||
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
        required: false,
      })),
    )
  )
    throw new BadRequestException('GAME_RECIPE_UNSUPPORTED');
  return {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: recipe.eggKey,
    name: raw.metadata.name,
    version: raw.metadata.version,
    description: raw.metadata.description,
    category: 'server',
    runtime: { image: VALHEIM_RUNTIME_IMAGE, startup: 'steam-game' },
    resources: {
      memoryMb: recipe.memoryMb,
      cpuPercent: 100,
      diskMb: recipe.diskMb,
    },
    variables: recipe.variables.map((v) => ({
      name: v.name,
      required: false,
      secret: v.secret,
    })),
    network: steamGameNetwork(recipe),
    catalog: {
      contractVersion: 2,
      workingDirectory: '/app',
      install: { mode: 'steamcmd', packageManager: 'none' },
      startup: { mode: 'steam-game', entrypoint: recipe.binary },
      versions: [],
      profiles: [],
    },
    ...(raw.artwork ? { artwork: raw.artwork } : {}),
  };
}
