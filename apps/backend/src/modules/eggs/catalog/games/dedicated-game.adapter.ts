import { BadRequestException } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import {
  HYTALE_EGG_KEY,
  HYTALE_NETWORK,
  HYTALE_RUNTIME_IMAGE,
  SEVEN_DAYS_EGG_KEY,
  SEVEN_DAYS_NETWORK,
  VALHEIM_RUNTIME_IMAGE,
  type EggManifest,
} from '@shared/types';
import { fields, record } from '../egg-catalog-options';

/** A declarative catalog never grants the ability to replace the agent's fixed execution recipe. */
export function adaptDedicatedGame(raw: Record<string, unknown>): EggManifest {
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
    !record(raw.provisioning) ||
    typeof raw.metadata.name !== 'string' ||
    typeof raw.metadata.version !== 'string' ||
    (raw.metadata.description !== undefined &&
      typeof raw.metadata.description !== 'string') ||
    raw.metadata.category !== 'games'
  )
    throw new BadRequestException('Unsupported dedicated game');
  const hytale = raw.metadata.id === HYTALE_EGG_KEY;
  if (!hytale && raw.metadata.id !== SEVEN_DAYS_EGG_KEY)
    throw new BadRequestException('Unsupported dedicated game');
  const image = hytale ? HYTALE_RUNTIME_IMAGE : VALHEIM_RUNTIME_IMAGE;
  const network = hytale ? HYTALE_NETWORK : SEVEN_DAYS_NETWORK;
  const variables = hytale
    ? [{ name: 'HYTALE_PATCHLINE', type: 'string', required: true }]
    : [
        'SDTD_SERVER_NAME',
        'SDTD_GAME_NAME',
        'SDTD_WORLD',
        'SDTD_MAX_PLAYERS',
        'SDTD_BRANCH',
      ]
        .map((name) => ({ name, type: 'string', required: true }))
        .concat([
          { name: 'SDTD_PASSWORD', type: 'secret', required: false },
          { name: 'SDTD_PLATFORM', type: 'string', required: false },
        ]);
  const provisioning = hytale
    ? {
        kind: 'hytale',
        javaMajor: 25,
        platform: 'linux',
        architecture: 'amd64',
        authentication: 'owner-device-code',
        downloaderUrl: 'https://downloader.hytale.com/hytale-downloader.zip',
        downloaderSha256:
          '9f6939cce346d2ad09490728bbd4b8a5bbe5cb3fd7f3934f2b52e3f2fa0b0aaf',
      }
    : {
        kind: 'steamcmd',
        game: '7-days-to-die',
        appId: 294420,
        login: 'anonymous',
        branch: 'public',
        platform: 'linux',
        architecture: 'amd64',
        stopSignal: 'SIGINT',
        stopTimeoutSeconds: 120,
      };
  const start = hytale
    ? {
        executable: 'java',
        args: [
          '-XX:MaxRAMPercentage=75.0',
          '-jar',
          'Server/HytaleServer.jar',
          '--assets',
          'Assets.zip',
          '--bind',
          '0.0.0.0:5520',
        ],
      }
    : {
        executable: '7DaysToDieServer.x86_64',
        args: [
          '-quit',
          '-batchmode',
          '-nographics',
          '-dedicated',
          '-configfile=/app/project/tyravex-serverconfig.xml',
          '-logfile',
          '-',
        ],
      };
  if (
    !isDeepStrictEqual(raw.runtime, {
      reference: image,
      workingDirectory: '/app',
    }) ||
    !isDeepStrictEqual(raw.source, { kind: 'none' }) ||
    !isDeepStrictEqual(raw.network, {
      ports: network.ports.map(({ name, protocol, containerPort }) => ({
        name,
        protocol,
        containerPort,
      })),
    }) ||
    !isDeepStrictEqual(raw.variables, variables) ||
    !isDeepStrictEqual(raw.provisioning, provisioning) ||
    !isDeepStrictEqual(raw.lifecycle, { start }) ||
    !isDeepStrictEqual(raw.storage, {
      mounts: [
        {
          name: hytale ? 'hytale-vanilla-data' : 'sevendaystodie-data',
          containerPath: '/app',
        },
      ],
    })
  )
    throw new BadRequestException('Unsupported dedicated game recipe');
  return {
    format: 'tyravex-egg',
    formatVersion: 1,
    id: String(raw.metadata.id),
    name: String(raw.metadata.name),
    version: String(raw.metadata.version),
    description: raw.metadata.description ?? '',
    category: 'server',
    runtime: { image, startup: hytale ? 'hytale' : '7-days-to-die' },
    resources: {
      memoryMb: hytale ? 4096 : 8192,
      cpuPercent: 100,
      diskMb: hytale ? 16384 : 20480,
    },
    variables: variables.map((row) => ({
      name: row.name,
      required: row.required,
      secret: row.type === 'secret',
    })),
    network,
    catalog: {
      contractVersion: 2,
      workingDirectory: '/app',
      install: { mode: hytale ? 'hytale' : 'steamcmd', packageManager: 'none' },
      startup: { mode: hytale ? 'hytale' : '7-days-to-die' },
      versions: [],
      profiles: [],
    },
    ...(raw.artwork ? { artwork: raw.artwork } : {}),
  };
}
