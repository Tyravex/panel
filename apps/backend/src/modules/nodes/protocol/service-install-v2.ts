import {
  VALHEIM_RUNTIME_IMAGE,
  steamGameRecipe,
  nativeArchiveRecipe,
  HYTALE_RUNTIME_IMAGE,
  isMinecraftSoftwareArtifact,
  isMinecraftProxyArtifact,
  isMinecraftProxySettings,
  type ServiceInstallPayloadV2,
} from '@shared/types';
import { validateCatalogOptions } from '@/modules/eggs/catalog/egg-catalog-options';
import {
  isServicePortBindings,
  isOptionalHostIp,
} from './service-network-bindings';

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const keys = (value: Record<string, unknown>, names: string[]) =>
  Object.keys(value).every((key) => names.includes(key));
const text = (value: unknown, max = 128): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= max &&
  !/[\r\n\0]/.test(value);

export function isServiceInstallPayloadV2(
  value: unknown,
): value is ServiceInstallPayloadV2 {
  if (
    !object(value) ||
    !keys(value, [
      'formatVersion',
      'serviceId',
      'jobId',
      'nodeId',
      'egg',
      'runtime',
      'resources',
      'catalog',
      'project',
      'diskPolicy',
      'variables',
      'network',
    ]) ||
    value.formatVersion !== 2 ||
    value.diskPolicy !== 'MONITORED_STOP'
  )
    return false;
  if (
    ![value.serviceId, value.jobId, value.nodeId].every(
      (entry) => text(entry) && /^[A-Za-z0-9_-]+$/.test(entry),
    )
  )
    return false;
  if (
    !object(value.egg) ||
    !keys(value.egg, ['id', 'key', 'version']) ||
    ![value.egg.id, value.egg.key, value.egg.version].every((entry) =>
      text(entry),
    )
  )
    return false;
  if (
    !object(value.runtime) ||
    !keys(value.runtime, ['image']) ||
    !text(value.runtime.image, 255) ||
    /\s/.test(value.runtime.image) ||
    value.runtime.image.startsWith('-')
  )
    return false;
  if (
    !object(value.resources) ||
    !keys(value.resources, ['memoryMb', 'cpuPercent', 'diskMb'])
  )
    return false;
  const limits = value.resources;
  if (
    ![limits.memoryMb, limits.cpuPercent, limits.diskMb].every(
      (entry) => typeof entry === 'number' && Number.isSafeInteger(entry),
    ) ||
    (limits.memoryMb as number) < 128 ||
    (limits.memoryMb as number) > 1048576 ||
    (limits.cpuPercent as number) < 1 ||
    (limits.cpuPercent as number) > 100 ||
    (limits.diskMb as number) < 1 ||
    (limits.diskMb as number) > 10485760
  )
    return false;
  if (!object(value.project)) return false;
  if (
    !isOptionalHostIp(value.project.hostIp) ||
    (value.project.hostIp !== undefined &&
      ![
        'minecraft',
        'minecraft-proxy',
        'steam',
        'hytale',
        'native-game',
      ].includes(String(value.project.kind)))
  )
    return false;
  if (
    value.network !== undefined &&
    (!isServicePortBindings(value.network) ||
      [
        'minecraft',
        'minecraft-proxy',
        'steam',
        'hytale',
        'native-game',
      ].includes(String(value.project.kind)))
  )
    return false;
  if (value.project.kind === 'native-game') {
    const p = value.project,
      r = nativeArchiveRecipe(String(value.egg.key));
    if (
      !r ||
      !keys(p, ['kind', 'recipeId', 'hostPort', 'hostIp', 'subdirectory']) ||
      p.recipeId !== r.id ||
      p.subdirectory !== '.' ||
      !Number.isSafeInteger(p.hostPort) ||
      Number(p.hostPort) < 1024 ||
      Number(p.hostPort) >
        65535 - Math.max(...r.ports.map((port) => port.hostOffset)) ||
      value.runtime.image !== VALHEIM_RUNTIME_IMAGE ||
      Number(limits.memoryMb) < r.memoryMb ||
      Number(limits.diskMb) < r.diskMb
    )
      return false;
  } else if (value.project.kind === 'hytale') {
    const project = value.project;
    if (
      !keys(project, ['kind', 'hostPort', 'hostIp', 'subdirectory']) ||
      project.subdirectory !== '.' ||
      !Number.isSafeInteger(project.hostPort) ||
      Number(project.hostPort) < 1024 ||
      Number(project.hostPort) > 65535 ||
      value.runtime.image !== HYTALE_RUNTIME_IMAGE ||
      value.egg.key !== 'tyravex.hytale.vanilla' ||
      Number(limits.memoryMb) < 4096 ||
      Number(limits.diskMb) < 16384
    )
      return false;
  } else if (value.project.kind === 'steam') {
    const project = value.project;
    const recipe = steamGameRecipe(String(value.egg.key));
    const lastPort = recipe
      ? 65535 - Math.max(...recipe.ports.map((p) => p.hostOffset))
      : project.appId === 294420
        ? 65532
        : 65534;
    if (
      !keys(project, ['kind', 'appId', 'hostPort', 'hostIp', 'subdirectory']) ||
      !Number.isSafeInteger(project.appId) ||
      ![896660, 294420, ...(recipe ? [recipe.appId] : [])].includes(
        Number(project.appId),
      ) ||
      project.subdirectory !== '.' ||
      !Number.isSafeInteger(project.hostPort) ||
      Number(project.hostPort) < 1024 ||
      Number(project.hostPort) > lastPort ||
      (recipe?.primaryPortRange !== undefined &&
        (Number(project.hostPort) < recipe.primaryPortRange.minimum ||
          Number(project.hostPort) > recipe.primaryPortRange.maximum)) ||
      value.runtime.image !== VALHEIM_RUNTIME_IMAGE ||
      value.egg.key !==
        (recipe?.eggKey ??
          (project.appId === 294420
            ? 'tyravex.sevendaystodie.vanilla'
            : 'tyravex.valheim.vanilla')) ||
      (recipe && project.appId !== recipe.appId) ||
      Number(limits.memoryMb) <
        (recipe?.memoryMb ?? (project.appId === 294420 ? 8192 : 4096)) ||
      Number(limits.diskMb) <
        (recipe?.diskMb ?? (project.appId === 294420 ? 20480 : 10240))
    )
      return false;
  } else if (value.project.kind === 'minecraft') {
    const project = value.project;
    if (
      !keys(project, [
        'kind',
        'subdirectory',
        'version',
        'url',
        'sha1',
        'bytes',
        'javaMajor',
        'hostPort',
        'hostIp',
        'eulaAccepted',
        'softwareArtifact',
      ]) ||
      project.subdirectory !== '.' ||
      (project.softwareArtifact !== undefined &&
        (!isMinecraftSoftwareArtifact(project.softwareArtifact) ||
          (project.softwareArtifact.gameVersion !== undefined &&
            project.softwareArtifact.gameVersion !== project.version))) ||
      project.eulaAccepted !== true ||
      !text(project.version, 100) ||
      typeof project.sha1 !== 'string' ||
      !/^[a-f0-9]{40}$/.test(project.sha1) ||
      project.url !==
        `https://piston-data.mojang.com/v1/objects/${project.sha1}/server.jar` ||
      !Number.isSafeInteger(project.bytes) ||
      Number(project.bytes) < 1 ||
      Number(project.bytes) > 536870912 ||
      ![8, 16, 17, 21, 25].includes(Number(project.javaMajor)) ||
      !Number.isSafeInteger(project.javaMajor) ||
      !Number.isSafeInteger(project.hostPort) ||
      Number(project.hostPort) < 1024 ||
      Number(project.hostPort) > 65535
    )
      return false;
  } else if (value.project.kind === 'minecraft-proxy') {
    const p = value.project;
    if (
      !keys(p, [
        'kind',
        'subdirectory',
        'javaMajor',
        'hostPort',
        'hostIp',
        'artifact',
        'proxy',
      ]) ||
      p.subdirectory !== '.' ||
      p.javaMajor !== 25 ||
      !Number.isSafeInteger(p.hostPort) ||
      Number(p.hostPort) < 1024 ||
      Number(p.hostPort) > 65535 ||
      !isMinecraftProxyArtifact(p.artifact) ||
      !isMinecraftProxySettings(p.proxy) ||
      p.artifact.engine !== p.proxy.engine ||
      value.egg.key !== 'tyravex.minecraft.proxy.' + p.proxy.engine ||
      value.network !== undefined
    )
      return false;
  } else if (value.project.kind === 'files') {
    const source = value.project;
    if (
      !keys(source, [
        'kind',
        'bundleId',
        'sha256',
        'fileCount',
        'totalBytes',
        'subdirectory',
      ]) ||
      typeof source.bundleId !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(source.bundleId) ||
      typeof source.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(source.sha256) ||
      !Number.isSafeInteger(source.fileCount) ||
      (source.fileCount as number) < 0 ||
      (source.fileCount as number) > 512 ||
      !Number.isSafeInteger(source.totalBytes) ||
      (source.totalBytes as number) < 0 ||
      (source.totalBytes as number) > 33554432 ||
      source.subdirectory !== '.'
    )
      return false;
  } else {
    if (
      !object(value.project) ||
      !keys(value.project, [
        'repositoryUrl',
        'reference',
        'commit',
        'subdirectory',
      ]) ||
      !text(value.project.repositoryUrl, 255) ||
      !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.git$/.test(
        value.project.repositoryUrl,
      ) ||
      !text(value.project.reference, 100) ||
      !/^[a-f0-9]{40}$/.test(String(value.project.commit))
    )
      return false;
    if (
      !text(value.project.subdirectory, 160) ||
      !/^(?:\.|[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*)$/.test(
        value.project.subdirectory,
      ) ||
      value.project.subdirectory
        .split('/')
        .some((part) => part === '..' || part === '.git')
    )
      return false;
  }
  if (
    !object(value.catalog) ||
    !keys(value.catalog, [
      'workingDirectory',
      'install',
      'startup',
      'profileId',
      'runtimeVersion',
    ])
  )
    return false;
  const catalog = value.catalog;
  if (
    (value.project.kind === 'native-game') !==
      (object(catalog.install) && catalog.install.mode === 'native-archive') ||
    (value.project.kind === 'native-game' &&
      (catalog.profileId !== null ||
        catalog.runtimeVersion !== null ||
        !object(catalog.startup) ||
        catalog.startup.mode !== 'native-game' ||
        catalog.startup.entrypoint !==
          nativeArchiveRecipe(String(value.egg.key))?.binary))
  )
    return false;
  if (
    (value.project.kind === 'hytale') !==
      (object(catalog.install) && catalog.install.mode === 'hytale') ||
    (value.project.kind === 'hytale' &&
      (catalog.runtimeVersion !== null || catalog.profileId !== null)) ||
    (value.project.kind === 'steam' &&
      (!object(catalog.startup) ||
        catalog.startup.mode !==
          (steamGameRecipe(String(value.egg.key))
            ? 'steam-game'
            : value.project.appId === 294420
              ? '7-days-to-die'
              : 'valheim') ||
        (steamGameRecipe(String(value.egg.key)) &&
          catalog.startup.entrypoint !==
            steamGameRecipe(String(value.egg.key))?.binary)))
  )
    return false;
  if (
    (value.project.kind === 'minecraft-proxy') !==
      (object(catalog.install) && catalog.install.mode === 'minecraft-proxy') ||
    (value.project.kind === 'minecraft-proxy' &&
      catalog.runtimeVersion !== '25')
  )
    return false;
  if (
    (value.project.kind === 'steam') !==
      (object(catalog.install) && catalog.install.mode === 'steamcmd') ||
    (value.project.kind === 'steam' &&
      (catalog.runtimeVersion !== null || catalog.profileId !== null))
  )
    return false;
  if (
    (value.project.kind === 'minecraft') !==
      (object(catalog.install) && catalog.install.mode === 'minecraft') ||
    (value.project.kind === 'minecraft' &&
      (catalog.runtimeVersion !== String(value.project.javaMajor) ||
        (object(value.project.softwareArtifact) &&
        value.project.softwareArtifact.engine === 'arclight'
          ? value.egg.key !== 'tyravex.minecraft.java.arclight' ||
            value.project.javaMajor !== 21 ||
            Number(value.resources.memoryMb) < 4096 ||
            catalog.profileId !== value.project.softwareArtifact.loader
          : catalog.profileId !== null)))
  )
    return false;
  try {
    validateCatalogOptions({
      contractVersion: 2,
      workingDirectory: catalog.workingDirectory,
      install: catalog.install,
      startup: catalog.startup,
      profiles: [],
      versions: [],
    });
  } catch {
    return false;
  }
  if (!(
    catalog.profileId === null ||
    (text(catalog.profileId, 64) && /^[a-z][a-z0-9-]*$/.test(catalog.profileId))
  ))
    return false;
  if (!(
    catalog.runtimeVersion === null ||
    (text(catalog.runtimeVersion, 20) &&
      /^(?:[0-9]+|3\.(?:11|12|13))$/.test(catalog.runtimeVersion))
  ))
    return false;
  if (!Array.isArray(value.variables) || value.variables.length > 64)
    return false;
  const seen = new Set<string>();
  for (const variable of value.variables) {
    if (
      !object(variable) ||
      !keys(variable, ['key', 'required']) ||
      !text(variable.key, 64) ||
      !/^[A-Z][A-Z0-9_]*$/.test(variable.key) ||
      typeof variable.required !== 'boolean' ||
      seen.has(variable.key)
    )
      return false;
    seen.add(variable.key);
  }
  return true;
}
