import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import type {
  MinecraftExtensionFile,
  MinecraftExtensionSearchHit,
} from '@shared/types';
import { fetchModrinthPack, resolveMrpack } from './modrinth-mrpack';

type Version = {
  environment?: string;
  version_type?: string;
  id: string;
  project_id: string;
  game_versions: string[];
  loaders: string[];
  dependencies: {
    dependency_type: string;
    version_id?: string | null;
    project_id?: string | null;
  }[];
  files: {
    primary?: boolean;
    filename: string;
    url: string;
    size: number;
    hashes: { sha512?: string };
  }[];
};
const identifier = /^[A-Za-z0-9_-]{1,96}$/;
export const extensionLoaders = (engine: string): string[] =>
  engine === 'purpur'
    ? ['purpur', 'paper', 'spigot', 'bukkit']
    : engine === 'paper'
      ? ['paper', 'spigot', 'bukkit']
      : engine === 'spigot'
        ? ['spigot', 'bukkit']
        : [engine];
export const extensionKind = (engine: string): 'plugin' | 'mod' => {
  if (['paper', 'spigot', 'purpur'].includes(engine)) return 'plugin';
  if (['fabric', 'forge', 'neoforge'].includes(engine)) return 'mod';
  throw new ConflictException('MC_EXTENSION_ENGINE_REQUIRED');
};

export function modrinthArtifact(
  version: Version,
  engine: string,
  gameVersion: string,
): MinecraftExtensionFile {
  if (
    !version ||
    ['client_only', 'singleplayer_only'].includes(version.environment ?? '') ||
    !identifier.test(version.id) ||
    !identifier.test(version.project_id) ||
    !Array.isArray(version.loaders) ||
    !Array.isArray(version.game_versions) ||
    !version.loaders.some((loader) =>
      extensionLoaders(engine).includes(loader),
    ) ||
    !version.game_versions.includes(gameVersion)
  )
    throw new ConflictException('MC_EXTENSION_INCOMPATIBLE');
  const file =
    version.files?.find((item) => item.primary) ?? version.files?.[0];
  if (
    !file ||
    !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,180}\.jar$/.test(file.filename) ||
    !/^[a-f0-9]{128}$/.test(file.hashes?.sha512 ?? '') ||
    !Number.isSafeInteger(file.size) ||
    file.size <= 0 ||
    file.size > 256 * 1024 * 1024
  )
    throw new ConflictException('MC_EXTENSION_ARTIFACT_INVALID');
  const url = new URL(file.url);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'cdn.modrinth.com' ||
    url.username ||
    url.password ||
    url.port ||
    !url.pathname.startsWith('/data/')
  )
    throw new ConflictException('MC_EXTENSION_SOURCE_UNTRUSTED');
  return {
    projectId: version.project_id,
    versionId: version.id,
    filename: file.filename,
    url: url.href,
    sha512: file.hashes.sha512!,
    size: file.size,
    kind: extensionKind(engine),
  };
}

@Injectable()
export class ModrinthProvider {
  constructor(private readonly remote: RemoteJsonService) {}
  private get(path: string) {
    return this.remote.getJson(`https://api.modrinth.com/v2/${path}`);
  }
  async search(
    query: string,
    engine: string,
    gameVersion: string,
  ): Promise<MinecraftExtensionSearchHit[]> {
    extensionKind(engine);
    if (query.length > 100) throw new BadRequestException('MC_INVALID_REQUEST');
    const params = new URLSearchParams({
      query,
      limit: '20',
      facets: JSON.stringify([
        extensionLoaders(engine).map((loader) => `categories:${loader}`),
        [`versions:${gameVersion}`],
        ['project_type:mod', 'project_type:plugin', 'project_type:modpack'],
      ]),
    });
    const result = (await this.get(`search?${params}`)) as {
      hits?: {
        project_id: string;
        title: string;
        description: string;
        project_type: string;
      }[];
    };
    return (result.hits ?? [])
      .slice(0, 20)
      .filter((hit) => identifier.test(hit.project_id))
      .map((hit) => ({
        projectId: hit.project_id,
        title: String(hit.title).slice(0, 180),
        description: String(hit.description).slice(0, 500),
        kind:
          hit.project_type === 'modpack' ? 'modpack' : extensionKind(engine),
      }));
  }
  async resolve(
    projectId: string,
    engine: string,
    gameVersion: string,
    engineVersion?: string | null,
  ) {
    if (!identifier.test(projectId))
      throw new BadRequestException('MC_INVALID_REQUEST');
    extensionKind(engine);
    const files = new Map<string, MinecraftExtensionFile>();
    const incompatible: { projectId: string; versionId?: string }[] = [];
    const visiting = new Set<string>();
    const latest = async (id: string) => {
      const params = new URLSearchParams({
        loaders: JSON.stringify(extensionLoaders(engine)),
        game_versions: JSON.stringify([gameVersion]),
      });
      const versions = (await this.get(
        `project/${encodeURIComponent(id)}/version?${params}`,
      )) as Version[];
      if (!Array.isArray(versions) || !versions.length)
        throw new ConflictException('MC_EXTENSION_INCOMPATIBLE');
      return (
        versions.find((version) => version.version_type === 'release') ??
        versions[0]
      );
    };
    const visit = async (version: Version, depth: number): Promise<void> => {
      if (depth > 8 || files.size >= 32)
        throw new ConflictException('MC_EXTENSION_DEPENDENCY_LIMIT');
      const file = modrinthArtifact(version, engine, gameVersion);
      if (files.has(file.projectId)) {
        if (files.get(file.projectId)!.versionId !== file.versionId)
          throw new ConflictException('MC_EXTENSION_DEPENDENCY_CONFLICT');
        return;
      }
      if (visiting.has(file.projectId))
        throw new ConflictException('MC_EXTENSION_DEPENDENCY_CONFLICT');
      visiting.add(file.projectId);
      for (const dependency of version.dependencies ?? []) {
        if (dependency.dependency_type === 'incompatible') {
          if (dependency.project_id)
            incompatible.push({
              projectId: dependency.project_id,
              versionId: dependency.version_id ?? undefined,
            });
          else if (dependency.version_id) {
            const other = (await this.get(
              `version/${encodeURIComponent(dependency.version_id)}`,
            )) as Version;
            incompatible.push({
              projectId: other.project_id,
              versionId: other.id,
            });
          }
          continue;
        }
        if (dependency.dependency_type !== 'required') continue;
        if (!dependency.version_id && !dependency.project_id)
          throw new ConflictException('MC_EXTENSION_DEPENDENCY_UNRESOLVED');
        const next = dependency.version_id
          ? ((await this.get(
              `version/${encodeURIComponent(dependency.version_id)}`,
            )) as Version)
          : await latest(dependency.project_id!);
        await visit(next, depth + 1);
      }
      visiting.delete(file.projectId);
      files.set(file.projectId, file);
    };
    const root = await latest(projectId);
    const primary = root.files?.find((file) => file.primary) ?? root.files?.[0];
    if (primary?.filename.endsWith('.mrpack')) {
      const data = await fetchModrinthPack(
        primary.url,
        primary.size,
        primary.hashes.sha512 ?? '',
      );
      const resolved = await resolveMrpack(
        data,
        { engine, gameVersion, engineVersion },
        root.project_id,
        root.id,
      );
      return {
        incompatible,
        files: resolved.files,
        pack: {
          projectId: root.project_id,
          versionId: root.id,
          sha512: primary.hashes.sha512!,
          loaderVersion: resolved.loaderVersion,
        },
      };
    }
    await visit(root, 0);
    const result = [...files.values()];
    if (
      new Set(result.map((file) => file.filename)).size !== result.length ||
      result.reduce((sum, file) => sum + file.size, 0) > 512 * 1024 * 1024
    )
      throw new ConflictException('MC_EXTENSION_DEPENDENCY_CONFLICT');
    if (
      incompatible.some((conflict) =>
        result.some(
          (file) =>
            file.projectId === conflict.projectId &&
            (!conflict.versionId || file.versionId === conflict.versionId),
        ),
      )
    )
      throw new ConflictException('MC_EXTENSION_DEPENDENCY_CONFLICT');
    return { files: result, pack: undefined, incompatible };
  }
}
