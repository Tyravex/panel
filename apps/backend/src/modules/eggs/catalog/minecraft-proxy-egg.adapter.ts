import { BadRequestException } from '@nestjs/common';
import {
  MINECRAFT_PROXY_ENGINES,
  type EggManifest,
  type MinecraftProxyEngine,
} from '@shared/types';
import { fields, record } from './egg-catalog-options';

/** Proxies use a distinct recipe: no world, EULA flag or arbitrary installer command. */
export function adaptMinecraftProxyEgg(
  raw: Record<string, unknown>,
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
  ]);
  if (
    raw.schemaVersion !== 2 ||
    !record(raw.metadata) ||
    raw.metadata.category !== 'games' ||
    !record(raw.provisioning)
  )
    throw new BadRequestException('Unsupported proxy Egg');
  fields(raw.provisioning, ['kind', 'engine']);
  const engine = raw.provisioning.engine as MinecraftProxyEngine;
  if (
    raw.provisioning.kind !== 'minecraft-proxy' ||
    !MINECRAFT_PROXY_ENGINES.includes(engine) ||
    raw.metadata.id !== `tyravex.minecraft.proxy.${engine}` ||
    JSON.stringify(raw.source) !== JSON.stringify({ kind: 'none' }) ||
    !record(raw.lifecycle) ||
    !record(raw.lifecycle.start) ||
    raw.lifecycle.start.executable !== 'java' ||
    JSON.stringify(raw.lifecycle.start.args) !==
      JSON.stringify(['-jar', '/data/server.jar']) ||
    !Array.isArray(raw.variables) ||
    raw.variables.length ||
    !record(raw.network) ||
    !Array.isArray(raw.network.ports) ||
    raw.network.ports.length !== 1 ||
    !record(raw.network.ports[0]) ||
    raw.network.ports[0].protocol !== 'tcp' ||
    raw.network.ports[0].containerPort !== 25565
  )
    throw new BadRequestException('Unsupported proxy recipe');
  return {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: String(raw.metadata.id),
    name: String(raw.metadata.name),
    version: String(raw.metadata.version),
    description:
      typeof raw.metadata.description === 'string'
        ? raw.metadata.description
        : '',
    category: 'server',
    runtime: {
      image: 'eclipse-temurin:25-jre',
      startup: 'java -Xms128M -XX:MaxRAMPercentage=75.0 -jar server.jar',
    },
    resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
    variables: [],
    catalog: {
      contractVersion: 2,
      workingDirectory: '/app',
      install: { mode: 'minecraft-proxy', packageManager: 'none' },
      startup: { mode: 'java-jar', entrypoint: 'server.jar' },
      proxy: { engine },
      defaultVersion: '25',
      versions: [{ version: '25', image: 'eclipse-temurin:25-jre' }],
      profiles: [],
    },
    ...(raw.artwork ? { artwork: raw.artwork } : {}),
  };
}
