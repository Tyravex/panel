import { matchesCompiledProfiles } from './games/compiled-profile-compatibility';
import { BadRequestException } from '@nestjs/common';
import {
  STEAM_GAME_RECIPES,
  ARCLIGHT_DEFAULT_PROFILE,
  arclightCatalogProfiles,
} from '@shared/types';
import { isDeepStrictEqual } from 'node:util';
import { validateEggArtwork } from '@/modules/artwork/eggs/egg-artwork-manifest';
import { validateMinecraftVersionPolicy } from '@/modules/services/minecraft/minecraft-version-policy';
import type {
  EggCatalogOptions,
  EggStartup,
  EggManifest,
  ServiceEggSelection,
  ServiceInstallCatalog,
} from '@shared/types';

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function fields(
  value: unknown,
  allowed: string[],
): asserts value is Record<string, unknown> {
  if (
    !record(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  )
    throw new BadRequestException('Unknown or invalid Egg configuration field');
}
export function text(value: unknown, max = 255): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= max &&
    !value.includes('\0')
  );
}
export function startup(value: unknown): asserts value is EggStartup {
  fields(value, ['mode', 'entrypoint']);
  if (value.mode === 'steam-game' || value.mode === 'native-game') {
    if (
      !text(value.entrypoint, 160) ||
      (!/^[A-Za-z0-9_./-]+$/.test(value.entrypoint) &&
        !(
          value.mode === 'steam-game' && value.entrypoint === 'Holdfast NaW'
        )) ||
      value.entrypoint.startsWith('/') ||
      value.entrypoint.split('/').includes('..')
    )
      throw new BadRequestException('Invalid native game entrypoint');
    return;
  }
  if (['valheim', '7-days-to-die', 'hytale'].includes(String(value.mode))) {
    if (value.entrypoint !== undefined)
      throw new BadRequestException('Valheim uses a fixed entrypoint');
    return;
  }
  if (value.mode === 'java-jar') {
    if (value.entrypoint !== 'server.jar')
      throw new BadRequestException('Minecraft requires server.jar');
    return;
  }
  if (!['npm-start', 'node-file', 'python-file'].includes(String(value.mode)))
    throw new BadRequestException('Unsupported startup mode');
  if (value.mode === 'npm-start') {
    if (value.entrypoint !== undefined)
      throw new BadRequestException('npm-start does not accept an entrypoint');
  } else if (
    !text(value.entrypoint, 160) ||
    !/^[a-zA-Z0-9_./-]+\.(?:[cm]?js|py)$/.test(value.entrypoint) ||
    value.entrypoint.startsWith('/') ||
    value.entrypoint.split('/').includes('..') ||
    (value.mode === 'python-file'
      ? !value.entrypoint.endsWith('.py')
      : !/\.[cm]?js$/.test(value.entrypoint))
  ) {
    throw new BadRequestException('Invalid startup entrypoint');
  }
}

export function validateCatalogOptions(
  value: unknown,
): asserts value is EggCatalogOptions {
  fields(value, [
    'gameRecipe',
    'contractVersion',
    'workingDirectory',
    'install',
    'startup',
    'defaultVersion',
    'versions',
    'defaultProfile',
    'profiles',
    'minecraft',
    'proxy',
  ]);
  if (value.contractVersion !== 2 || value.workingDirectory !== '/app')
    throw new BadRequestException('Unsupported Egg runtime contract');
  fields(value.install, ['mode', 'packageManager']);
  const minecraft =
    value.install.mode === 'minecraft' &&
    value.install.packageManager === 'none';
  const proxy =
    value.install.mode === 'minecraft-proxy' &&
    value.install.packageManager === 'none';
  const steam =
    value.install.mode === 'steamcmd' &&
    value.install.packageManager === 'none';
  const nativeArchive =
    value.install.mode === 'native-archive' &&
    value.install.packageManager === 'none';
  const hytale =
    value.install.mode === 'hytale' && value.install.packageManager === 'none';
  if (
    !minecraft &&
    !proxy &&
    !steam &&
    !nativeArchive &&
    !hytale &&
    !(
      (value.install.mode === 'nodejs' &&
        ['npm', 'pnpm'].includes(String(value.install.packageManager))) ||
      (value.install.mode === 'python' &&
        value.install.packageManager === 'pip')
    )
  )
    throw new BadRequestException('Unsupported dependency installer');
  startup(value.startup);
  if (
    !Array.isArray(value.versions) ||
    value.versions.length > 12 ||
    !Array.isArray(value.profiles) ||
    value.profiles.length > 16
  )
    throw new BadRequestException('Invalid Egg profiles or runtime versions');
  const gameRecipe = STEAM_GAME_RECIPES.find(
    (recipe) => recipe.id === value.gameRecipe,
  );
  const gameProfiles = !!(steam && gameRecipe?.profiles?.length);
  const arclight =
    minecraft &&
    record(value.minecraft) &&
    value.minecraft.engine === 'arclight';
  if (
    arclight &&
    (!isDeepStrictEqual(value.profiles, arclightCatalogProfiles()) ||
      value.defaultProfile !== ARCLIGHT_DEFAULT_PROFILE ||
      !isDeepStrictEqual(value.versions, [
        { version: '21', image: 'eclipse-temurin:21-jdk' },
      ]) ||
      value.defaultVersion !== '21')
  )
    throw new BadRequestException('Invalid reviewed Arclight profiles');
  if (value.gameRecipe !== undefined) {
    // Narrow the reviewed recipe explicitly; no untrusted profile may fill missing metadata.
    if (!steam || !gameRecipe || !gameRecipe.profiles?.length)
      throw new BadRequestException('Invalid compiled game profiles');
    const profiles = gameRecipe.profiles;
    if (
      !matchesCompiledProfiles(
        gameRecipe.id,
        value.profiles,
        profiles.map((profile) => ({
          ...profile,
          startup: { mode: 'steam-game', entrypoint: gameRecipe.binary },
        })),
      ) ||
      value.defaultProfile !== profiles[0].id ||
      !isDeepStrictEqual(value.startup, {
        mode: 'steam-game',
        entrypoint: gameRecipe.binary,
      })
    )
      throw new BadRequestException('Invalid compiled game profiles');
  }
  if (
    steam !==
      ['valheim', '7-days-to-die', 'steam-game'].includes(value.startup.mode) ||
    hytale !== (value.startup.mode === 'hytale') ||
    nativeArchive !== (value.startup.mode === 'native-game') ||
    ((steam || hytale || nativeArchive) &&
      ((!gameProfiles && value.profiles.length) ||
        value.versions.length ||
        (!gameProfiles && value.defaultProfile !== undefined) ||
        value.defaultVersion !== undefined))
  )
    throw new BadRequestException('Invalid Steam catalog');
  if (
    minecraft &&
    (value.startup.mode !== 'java-jar' ||
      (!arclight &&
        (value.profiles.length || value.defaultProfile !== undefined)))
  )
    throw new BadRequestException('Invalid Minecraft catalog');
  if (
    proxy &&
    (value.startup.mode !== 'java-jar' ||
      value.profiles.length ||
      value.defaultProfile !== undefined)
  )
    throw new BadRequestException('Invalid proxy catalog');
  if (value.proxy !== undefined) {
    fields(value.proxy, ['engine']);
    if (
      !proxy ||
      !['velocity', 'bungeecord'].includes(String(value.proxy.engine))
    )
      throw new BadRequestException('Invalid proxy identity');
  }
  if (!minecraft && !proxy && value.startup.mode === 'java-jar')
    throw new BadRequestException('Invalid Java installer');
  if (value.minecraft !== undefined) {
    if (!minecraft)
      throw new BadRequestException(
        'Minecraft policy requires a Minecraft installer',
      );
    fields(value.minecraft, ['versions', 'engine']);
    validateMinecraftVersionPolicy(value.minecraft.versions);
    if (
      value.minecraft.engine !== undefined &&
      ![
        'vanilla',
        'paper',
        'folia',
        'canvas',
        'spongevanilla',
        'arclight',
        'spigot',
        'purpur',
        'fabric',
        'quilt',
        'forge',
        'neoforge',
      ].includes(
        typeof value.minecraft.engine === 'string'
          ? value.minecraft.engine
          : '',
      )
    )
      throw new BadRequestException('Unsupported Minecraft engine');
  }
  const versions = new Set<string>();
  for (const entry of value.versions) {
    fields(entry, ['version', 'image']);
    if (
      !text(entry.version, 20) ||
      !/^(?:[0-9]+|3\.(?:11|12|13))$/.test(entry.version) ||
      !text(entry.image) ||
      versions.has(entry.version)
    )
      throw new BadRequestException('Invalid or duplicate runtime version');
    versions.add(entry.version);
  }
  if (
    value.defaultVersion !== undefined &&
    (typeof value.defaultVersion !== 'string' ||
      !versions.has(value.defaultVersion))
  )
    throw new BadRequestException('Unknown default runtime version');
  const profiles = new Set<string>();
  for (const profile of value.profiles) {
    fields(profile, [
      'id',
      'name',
      'startup',
      'runtimeVersion',
      'application',
      'variables',
      'install',
      'artwork',
      'automation',
    ]);
    if (
      profile.automation !== undefined &&
      (!gameProfiles || profile.automation !== 'rust-wipe')
    )
      throw new BadRequestException('Unsupported profile automation');
    if (profile.artwork !== undefined) validateEggArtwork(profile.artwork);
    if (
      !text(profile.id, 64) ||
      !/^[a-z][a-z0-9-]*$/.test(profile.id) ||
      !text(profile.name, 100) ||
      profiles.has(profile.id)
    )
      throw new BadRequestException('Invalid or duplicate Egg profile');
    profiles.add(profile.id);
    startup(profile.startup);
    if (profile.install !== undefined) {
      fields(profile.install, ['mode', 'packageManager']);
      if (
        profile.install.mode !== value.install.mode ||
        !(
          (profile.install.mode === 'nodejs' &&
            ['npm', 'pnpm'].includes(String(profile.install.packageManager))) ||
          (profile.install.mode === 'python' &&
            profile.install.packageManager === 'pip')
        )
      )
        throw new BadRequestException('Invalid profile installer');
    }
    if (
      profile.runtimeVersion !== undefined &&
      (typeof profile.runtimeVersion !== 'string' ||
        !versions.has(profile.runtimeVersion))
    )
      throw new BadRequestException('Unknown profile runtime version');
    if (profile.application !== undefined) {
      const app = profile.application;
      fields(app, [
        'description',
        'author',
        'version',
        'repositoryUrl',
        'reference',
        'subdirectory',
        'requirements',
      ]);
      if (
        !text(app.description, 1000) ||
        !text(app.author, 100) ||
        !text(app.version, 100) ||
        !text(app.repositoryUrl, 255) ||
        !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/.test(
          app.repositoryUrl,
        ) ||
        !text(app.reference, 160) ||
        // eslint-disable-next-line no-control-regex -- Reject literal control bytes in untrusted input.
        /[\s~^:?*[\\\x00-\x1f]/.test(app.reference) ||
        !text(app.subdirectory, 160) ||
        !/^(?:\.|[A-Za-z0-9_-][A-Za-z0-9_./-]*)$/.test(app.subdirectory) ||
        app.subdirectory.split('/').includes('..') ||
        (app.requirements !== undefined && !text(app.requirements, 1000))
      )
        throw new BadRequestException('Invalid application profile');
    }
    if (profile.variables !== undefined) {
      if (!Array.isArray(profile.variables) || profile.variables.length > 64)
        throw new BadRequestException('Invalid profile variables');
      const names = new Set<string>();
      for (const variable of profile.variables) {
        fields(variable, ['name', 'required', 'secret']);
        if (
          typeof variable.name !== 'string' ||
          !/^[A-Z][A-Z0-9_]{0,63}$/.test(variable.name) ||
          names.has(variable.name) ||
          typeof variable.required !== 'boolean' ||
          typeof variable.secret !== 'boolean'
        )
          throw new BadRequestException(
            'Invalid or duplicate profile variable',
          );
        names.add(variable.name);
      }
    }
  }
  if (
    value.defaultProfile !== undefined &&
    (typeof value.defaultProfile !== 'string' ||
      !profiles.has(value.defaultProfile))
  )
    throw new BadRequestException('Unknown default Egg profile');
  for (const configuration of [
    value.startup,
    ...(value.profiles as Record<string, unknown>[]).map((profile) => {
      startup(profile.startup);
      return profile.startup;
    }),
  ]) {
    if (
      !minecraft &&
      !proxy &&
      !steam &&
      !nativeArchive &&
      !hytale &&
      (value.install.mode === 'nodejs') ===
        (configuration.mode === 'python-file')
    )
      throw new BadRequestException(
        'Startup and dependency installer do not match',
      );
  }
}

/** Application declarations replace generic variables instead of merging incompatible tokens. */
export function resolveEggVariables(
  manifest: EggManifest,
  profileId?: string | null,
) {
  const selected = profileId || manifest.catalog?.defaultProfile;
  if (
    selected &&
    manifest.catalog &&
    !manifest.catalog.profiles.some((profile) => profile.id === selected)
  )
    throw new BadRequestException('Unknown Egg profile');
  return (
    manifest.catalog?.profiles.find((profile) => profile.id === selected)
      ?.variables ??
    manifest.variables ??
    []
  );
}

export function startupCommand(value: EggStartup): string {
  if (value.mode === 'steam-game' || value.mode === 'native-game')
    return value.mode;
  if (value.mode === 'hytale' || value.mode === '7-days-to-die')
    return value.mode;
  if (value.mode === 'valheim') return 'valheim';
  if (value.mode === 'java-jar')
    return 'java -Xms128M -XX:MaxRAMPercentage=75.0 -jar server.jar nogui';
  return value.mode === 'npm-start'
    ? 'npm start'
    : `${value.mode === 'node-file' ? 'node' : 'python'} ${value.entrypoint}`;
}

export function resolveEggSelection(
  manifest: EggManifest,
  selection: ServiceEggSelection = {},
) {
  const catalog = manifest.catalog;
  if (!catalog) {
    if (selection.profileId || selection.runtimeVersion)
      throw new BadRequestException(
        'This Egg has no selectable profiles or runtime versions',
      );
    return {
      image: manifest.runtime.image,
      startup: manifest.runtime.startup,
      profileId: null,
      runtimeVersion: null,
    };
  }
  validateCatalogOptions(catalog);
  const profileId = selection.profileId || catalog.defaultProfile;
  const profile = profileId
    ? catalog.profiles.find((entry) => entry.id === profileId)
    : undefined;
  if (profileId && !profile)
    throw new BadRequestException('Unknown Egg profile');
  const runtimeVersion =
    selection.runtimeVersion ||
    profile?.runtimeVersion ||
    catalog.defaultVersion;
  const runtime = runtimeVersion
    ? catalog.versions.find((entry) => entry.version === runtimeVersion)
    : undefined;
  if (runtimeVersion && !runtime)
    throw new BadRequestException('Unknown Egg runtime version');
  return {
    image: runtime?.image ?? manifest.runtime.image,
    startup: startupCommand(profile?.startup ?? catalog.startup),
    profileId: profileId ?? null,
    runtimeVersion: runtimeVersion ?? null,
  };
}

export function buildInstallCatalog(
  manifest: EggManifest,
  selection: ServiceEggSelection = {},
): ServiceInstallCatalog | null {
  if (!manifest.catalog) return null;
  const resolved = resolveEggSelection(manifest, selection);
  const profile = manifest.catalog.profiles.find(
    (entry) => entry.id === resolved.profileId,
  );
  return {
    workingDirectory: manifest.catalog.workingDirectory,
    install: profile?.install ?? manifest.catalog.install,
    startup: profile?.startup ?? manifest.catalog.startup,
    profileId: resolved.profileId,
    runtimeVersion: resolved.runtimeVersion,
  };
}
