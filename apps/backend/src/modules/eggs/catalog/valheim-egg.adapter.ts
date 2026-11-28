import { BadRequestException } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { VALHEIM_RUNTIME_IMAGE, type EggManifest } from '@shared/types';
import { fields, record } from './egg-catalog-options';

export function adaptValheimEgg(raw: Record<string, unknown>): EggManifest {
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
    raw.metadata.id !== 'tyravex.valheim.vanilla' ||
    raw.metadata.category !== 'games' ||
    typeof raw.metadata.name !== 'string' ||
    typeof raw.metadata.version !== 'string'
  )
    throw new BadRequestException('Unsupported Steam Egg');
  const same = isDeepStrictEqual;
  const variables = [
    { name: 'VALHEIM_NAME', type: 'string', required: true },
    { name: 'VALHEIM_WORLD', type: 'string', required: true },
    { name: 'VALHEIM_PASSWORD', type: 'secret', required: true },
  ];
  if (
    !same(raw.runtime, {
      reference: VALHEIM_RUNTIME_IMAGE,
      workingDirectory: '/app',
    }) ||
    !same(raw.source, { kind: 'none' }) ||
    !same(raw.network, {
      ports: [
        { name: 'game', protocol: 'udp', containerPort: 2456 },
        { name: 'query', protocol: 'udp', containerPort: 2457 },
      ],
    }) ||
    !same(raw.storage, {
      mounts: [{ name: 'valheim-data', containerPath: '/app' }],
    }) ||
    !same(raw.variables, variables) ||
    !same(raw.provisioning, {
      kind: 'steamcmd',
      game: 'valheim',
      appId: 896660,
      login: 'anonymous',
      branch: 'public',
      platform: 'linux',
      architecture: 'amd64',
      stopSignal: 'SIGINT',
      stopTimeoutSeconds: 120,
    }) ||
    !same(raw.lifecycle, {
      start: {
        executable: 'valheim_server.x86_64',
        args: [
          '-nographics',
          '-batchmode',
          '-name',
          '{{VALHEIM_NAME}}',
          '-port',
          '2456',
          '-world',
          '{{VALHEIM_WORLD}}',
          '-password',
          '{{VALHEIM_PASSWORD}}',
          '-savedir',
          '/app/project/saves',
          '-public',
          '0',
        ],
      },
    })
  )
    throw new BadRequestException('Unsupported Valheim execution recipe');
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
    runtime: { image: VALHEIM_RUNTIME_IMAGE, startup: 'valheim' },
    resources: { memoryMb: 4096, cpuPercent: 100, diskMb: 10240 },
    variables: variables.map((variable) => ({
      name: variable.name,
      required: true,
      secret: variable.type === 'secret',
    })),
    catalog: {
      contractVersion: 2,
      workingDirectory: '/app',
      install: { mode: 'steamcmd', packageManager: 'none' },
      startup: { mode: 'valheim' },
      versions: [],
      profiles: [],
    },
    ...(raw.artwork ? { artwork: raw.artwork as EggManifest['artwork'] } : {}),
  };
}
