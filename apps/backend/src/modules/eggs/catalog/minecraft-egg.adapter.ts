import { BadRequestException } from '@nestjs/common';
import {
  MINECRAFT_INSTALL_ENGINES,
  ARCLIGHT_DEFAULT_PROFILE,
  arclightCatalogProfiles,
  type EggManifest,
  type MinecraftInstallEngine,
} from '@shared/types';
import { validateMinecraftVersionPolicy } from '@/modules/services/minecraft/minecraft-version-policy';
import { fields, record } from './egg-catalog-options';

/** Only named, agent-owned Minecraft recipes are executable; Eggs cannot supply installers. */
export function adaptMinecraftEgg(raw: Record<string, unknown>): EggManifest {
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
    typeof raw.metadata.name !== 'string' ||
    typeof raw.metadata.version !== 'string' ||
    !record(raw.provisioning) ||
    !['minecraft-vanilla', 'minecraft'].includes(String(raw.provisioning.kind))
  )
    throw new BadRequestException('Unsupported Minecraft Egg v2');
  fields(raw.provisioning, ['kind', 'versions', 'engine', 'profiles']);
  const engine =
    raw.provisioning.kind === 'minecraft-vanilla'
      ? 'vanilla'
      : raw.provisioning.engine;
  if (
    !MINECRAFT_INSTALL_ENGINES.includes(engine as MinecraftInstallEngine) ||
    raw.metadata.id !== 'tyravex.minecraft.java.' + String(engine) ||
    (raw.provisioning.kind === 'minecraft-vanilla' &&
      raw.provisioning.engine !== undefined)
  )
    throw new BadRequestException('Unsupported Minecraft engine identity');
  validateMinecraftVersionPolicy(raw.provisioning.versions);
  if (
    engine === 'arclight'
      ? JSON.stringify(raw.provisioning.profiles) !==
        JSON.stringify(['neoforge', 'fabric'])
      : raw.provisioning.profiles !== undefined
  )
    throw new BadRequestException('Unsupported Minecraft loader profiles');
  if (
    JSON.stringify(raw.source) !== JSON.stringify({ kind: 'none' }) ||
    !record(raw.network) ||
    !Array.isArray(raw.network.ports) ||
    raw.network.ports.length !== 1 ||
    !record(raw.network.ports[0]) ||
    raw.network.ports[0].protocol !== 'tcp' ||
    raw.network.ports[0].containerPort !== 25565 ||
    !record(raw.lifecycle) ||
    !record(raw.lifecycle.start) ||
    raw.lifecycle.start.executable !== 'java' ||
    JSON.stringify(raw.lifecycle.start.args) !==
      JSON.stringify(['-jar', '/data/server.jar', 'nogui']) ||
    !Array.isArray(raw.variables) ||
    raw.variables.length
  )
    throw new BadRequestException('Unsupported Minecraft execution recipe');
  return {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: raw.metadata.id,
    name: raw.metadata.name,
    version: raw.metadata.version,
    description:
      typeof raw.metadata.description === 'string'
        ? raw.metadata.description
        : '',
    category: 'server',
    runtime: {
      image: ['canvas', 'spongevanilla'].includes(String(engine))
        ? 'eclipse-temurin:25-jre'
        : engine === 'arclight'
          ? 'eclipse-temurin:21-jdk'
          : 'eclipse-temurin:21-jre',
      startup: 'java -Xms128M -XX:MaxRAMPercentage=75.0 -jar server.jar nogui',
    },
    resources: {
      memoryMb: ['canvas', 'arclight'].includes(String(engine)) ? 4096 : 2048,
      cpuPercent: 100,
      diskMb: 4096,
    },
    variables: [],
    catalog: {
      contractVersion: 2,
      workingDirectory: '/app',
      install: { mode: 'minecraft', packageManager: 'none' },
      startup: { mode: 'java-jar', entrypoint: 'server.jar' },
      minecraft: {
        engine: engine as MinecraftInstallEngine,
        versions: raw.provisioning.versions,
      },
      defaultVersion: ['canvas', 'spongevanilla'].includes(String(engine))
        ? '25'
        : '21',
      profiles: engine === 'arclight' ? arclightCatalogProfiles() : [],
      ...(engine === 'arclight'
        ? { defaultProfile: ARCLIGHT_DEFAULT_PROFILE }
        : {}),
      versions: (engine === 'spongevanilla'
        ? [25]
        : engine === 'arclight'
          ? [21]
          : [8, 16, 17, 21, 25]
      ).map((version) => ({
        version: String(version),
        image: `eclipse-temurin:${version}-${['forge', 'neoforge', 'spigot', 'arclight'].includes(String(engine)) ? 'jdk' : 'jre'}`,
      })),
    },
    ...(raw.artwork ? { artwork: raw.artwork } : {}),
  };
}
