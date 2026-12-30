import { isApplicationEnvironmentKey } from '@/modules/services/configuration/service-environment.keys';
import {
  filesDescriptor,
  readFilesManifest,
  emptyFilesManifest,
} from '@/modules/services/files/project-files.manifest';
import { BadRequestException } from '@nestjs/common';
import type {
  EggManifest,
  ServiceMinecraftProject,
  ServiceSteamProject,
  ServicePortBinding,
} from '@shared/types';
import { validateGameEnvironment } from '@/modules/services/games/game-environment';
import { HYTALE_AUTH_VARIABLES } from '@shared/types';
import {
  buildInstallCatalog,
  resolveEggSelection,
  resolveEggVariables,
} from '@/modules/eggs/catalog/egg-catalog-options';
import { decryptServiceEnvironment } from '@/modules/services/configuration/service-environment.crypto';
import { isServiceInstallPayloadV2 } from '@/modules/nodes/protocol/service-install-v2';

interface Configuration {
  sourceType?: string;
  filesManifest?: unknown;
  profileId: string | null;
  runtimeVersion: string | null;
  environmentEncrypted: string | null;
  projectRepositoryUrl: string | null;
  projectRef: string | null;
  projectCommit: string | null;
  projectSubdirectory: string | null;
}
/** Capture a validated installation definition instead of letting dispatch reread a mutable Egg. */
export function createServiceInstallSnapshotV2(
  service: {
    id: string;
    nodeId: string | null;
    memoryMb: number | null;
    cpuPercent: number | null;
    diskMb: number | null;
    eggConfiguration: Configuration | null;
  },
  egg: { id: string; key: string; version: string },
  manifest: EggManifest,
  minecraft?:
    | ServiceMinecraftProject
    | import('@shared/types').ServiceNativeArchiveProject
    | ServiceSteamProject
    | import('@shared/types').ServiceHytaleProject
    | import('@shared/types').ServiceMinecraftProxyProject,
  network?: ServicePortBinding[],
) {
  const isMinecraft = manifest.catalog?.install.mode === 'minecraft';
  const isProxy = manifest.catalog?.install.mode === 'minecraft-proxy';
  if (isProxy && minecraft?.kind !== 'minecraft-proxy')
    throw new BadRequestException('PROXY_CONFIGURATION_REQUIRED');
  const isHytale = manifest.catalog?.install.mode === 'hytale';
  if (isHytale && minecraft?.kind !== 'hytale')
    throw new BadRequestException('HYTALE_CONFIGURATION_REQUIRED');
  const isNativeArchive = manifest.catalog?.install.mode === 'native-archive';
  if (isNativeArchive && minecraft?.kind !== 'native-game')
    throw new BadRequestException('PORT_ALLOCATION_REQUIRED');
  const isSteam = manifest.catalog?.install.mode === 'steamcmd';
  if (
    isMinecraft &&
    (!minecraft ||
      minecraft.kind !== 'minecraft' ||
      String(minecraft.javaMajor) !== service.eggConfiguration?.runtimeVersion)
  )
    throw new BadRequestException('MINECRAFT_CONFIGURATION_REQUIRED');
  if (isSteam && minecraft?.kind !== 'steam')
    throw new BadRequestException('STEAM_PORT_ALLOCATION_INVALID');
  const configuration = service.eggConfiguration;
  if (!configuration) throw new BadRequestException('PROJECT_FILES_REQUIRED');
  const sourceType =
    configuration.sourceType ??
    (configuration.projectRepositoryUrl ? 'GIT' : 'FILES');
  const files = readFilesManifest(configuration.filesManifest);
  if (
    !isSteam &&
    !isNativeArchive &&
    !isHytale &&
    sourceType !== 'FILES' &&
    (!configuration.projectRepositoryUrl ||
      !configuration.projectRef ||
      !configuration.projectCommit)
  )
    throw new BadRequestException(
      sourceType === 'APPLICATION'
        ? 'APPLICATION_PROFILE_REQUIRED'
        : 'PUBLIC_GIT_PROJECT_REQUIRED',
    );
  const selection = {
    profileId: configuration.profileId ?? undefined,
    runtimeVersion: configuration.runtimeVersion ?? undefined,
  };
  const catalog = buildInstallCatalog(manifest, selection);
  if (!catalog) throw new BadRequestException('INSTALL_CONTRACT_V2_REQUIRED');
  const runtime = resolveEggSelection(manifest, selection);
  const values = decryptServiceEnvironment(
    service.id,
    configuration.environmentEncrypted,
  );
  if (Object.values(values).some((value) => /[\r\n\0]/.test(value)))
    throw new BadRequestException('INVALID_ENVIRONMENT_VALUE');
  if (isSteam || isNativeArchive || isHytale)
    validateGameEnvironment(
      manifest.catalog!.startup.mode,
      values,
      manifest.id,
    );
  for (const variable of resolveEggVariables(manifest, selection.profileId))
    if (variable.required && !values[variable.name])
      throw new BadRequestException('REQUIRED_VARIABLES_MISSING');
  const payload = {
    formatVersion: 2,
    serviceId: service.id,
    jobId: 'validation',
    nodeId: service.nodeId,
    // Database rows may contain extra fields; the agent accepts only this descriptor.
    egg: { id: egg.id, key: egg.key, version: egg.version },
    runtime: { image: runtime.image },
    catalog,
    resources: {
      memoryMb: service.memoryMb,
      cpuPercent: service.cpuPercent,
      diskMb: service.diskMb,
    },
    project:
      isMinecraft || isProxy || isSteam || isNativeArchive || isHytale
        ? minecraft
        : sourceType === 'FILES'
          ? filesDescriptor(files ?? emptyFilesManifest())
          : {
              repositoryUrl: configuration.projectRepositoryUrl,
              reference: configuration.projectRef,
              commit: configuration.projectCommit,
              subdirectory: configuration.projectSubdirectory ?? '.',
            },
    diskPolicy: 'MONITORED_STOP',
    ...(!isMinecraft &&
    !isProxy &&
    !isSteam &&
    !isNativeArchive &&
    !isHytale &&
    network?.length
      ? { network }
      : {}),
    // Persist variable declarations only; plaintext values do not belong in the durable job snapshot.
    variables: [
      ...(isHytale
        ? HYTALE_AUTH_VARIABLES.map((name) => ({
            name,
            required: false,
            secret: true,
          }))
        : []),
      ...resolveEggVariables(manifest, selection.profileId),
      ...Object.keys(values)
        .filter(
          (name) =>
            isApplicationEnvironmentKey(name) &&
            !resolveEggVariables(manifest, selection.profileId).some(
              (variable) => variable.name === name,
            ),
        )
        .map((name) => ({ name, required: false })),
    ].map((variable) => ({
      key: variable.name,
      required: variable.required,
    })),
  };
  if (!isServiceInstallPayloadV2(payload))
    throw new BadRequestException('Invalid installation configuration');
  const snapshot = { ...payload };
  Reflect.deleteProperty(snapshot, 'jobId');
  Reflect.deleteProperty(snapshot, 'serviceId');
  return snapshot;
}
