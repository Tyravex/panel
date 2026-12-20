import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import type {
  MinecraftExtensionFile,
  MinecraftExtensionSearchHit,
  MinecraftExtensionCatalog,
  MinecraftExtensionVersion,
} from '@shared/types';
import { minecraftExtensionSupport } from '@shared/types';
import { fetchModrinthPack, resolveMrpack } from './modrinth-mrpack';
import {
  catalogOptions,
  extensionIcon,
  extensionIdentifier,
  type ExtensionCatalogOptions,
} from './modrinth-catalog';

type Version = {
  name?: string;
  version_number?: string;
  date_published?: string;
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
const identifier = extensionIdentifier;
export const extensionLoaders = (engine: string): string[] =>
  minecraftExtensionSupport(engine)?.loaders ?? [];
export const extensionKind = (engine: string): 'plugin' | 'mod' => {
  const support = minecraftExtensionSupport(engine);
  if (support) return support.kind;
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
    (!['velocity', 'bungeecord'].includes(engine) &&
      !version.game_versions.includes(gameVersion))
  )
    throw new ConflictException('MC_EXTENSION_INCOMPATIBLE');
  const file = Array.isArray(version.files)
    ? (version.files.find((item) => item?.primary) ?? version.files[0])
    : undefined;
  if (
    !file ||
    !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,180}\.jar$/.test(file.filename) ||
    !/^[a-f0-9]{128}$/.test(file.hashes?.sha512 ?? '') ||
    !Number.isSafeInteger(file.size) ||
    file.size <= 0 ||
    file.size > 256 * 1024 * 1024
  )
    throw new ConflictException('MC_EXTENSION_ARTIFACT_INVALID');
  let url: URL;
  try {
    url = new URL(file.url);
  } catch {
    throw new ConflictException('MC_EXTENSION_SOURCE_UNTRUSTED');
  }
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
    options: ExtensionCatalogOptions = {},
  ): Promise<MinecraftExtensionCatalog> {
    const selection = catalogOptions(engine, options);
    if (query.length > 100) throw new BadRequestException('MC_INVALID_REQUEST');
    const params = new URLSearchParams({
      query,
      limit: '20',
      offset: String(selection.offset),
      index: selection.sort,
      facets: JSON.stringify([
        extensionLoaders(engine).map((loader) => `categories:${loader}`),
        ...(['velocity', 'bungeecord'].includes(engine)
          ? []
          : [[`versions:${gameVersion}`]]),
        [
          selection.kind === 'modpack'
            ? 'project_type:modpack'
            : 'project_type:mod',
          ...(selection.kind === 'plugin' ? ['project_type:plugin'] : []),
        ],
        ['environment!=client_only'],
        ['environment!=singleplayer_only'],
      ]),
    });
    const result = (await this.get(`search?${params}`)) as {
      hits?: {
        project_id: string;
        title: string;
        description: string;
        project_type: string;
        author?: string;
        icon_url?: unknown;
        downloads?: number;
      }[];
      total_hits?: number;
    };
    if (!result || !Array.isArray(result.hits))
      throw new ConflictException('MC_EXTENSION_CATALOG_UNAVAILABLE');
    const hits: MinecraftExtensionSearchHit[] = result.hits
      .slice(0, 20)
      .filter(
        (hit) =>
          hit &&
          typeof hit.project_id === 'string' &&
          identifier.test(hit.project_id),
      )
      .map((hit) => ({
        projectId: hit.project_id,
        title: String(hit.title).slice(0, 180),
        description: String(hit.description).slice(0, 500),
        kind: selection.kind,
        author:
          typeof hit.author === 'string' ? hit.author.slice(0, 100) : undefined,
        iconUrl: extensionIcon(hit.icon_url),
        downloads:
          Number.isSafeInteger(hit.downloads) && hit.downloads! >= 0
            ? hit.downloads
            : undefined,
      }));
    return {
      hits,
      offset: selection.offset,
      limit: 20,
      total:
        Number.isSafeInteger(result.total_hits) && result.total_hits! >= 0
          ? result.total_hits!
          : hits.length,
    };
  }
  async versions(
    projectId: string,
    engine: string,
    gameVersion: string,
  ): Promise<MinecraftExtensionVersion[]> {
    if (!identifier.test(projectId))
      throw new BadRequestException('MC_INVALID_REQUEST');
    extensionKind(engine);
    const params = new URLSearchParams({
      loaders: JSON.stringify(extensionLoaders(engine)),
      ...(['velocity', 'bungeecord'].includes(engine)
        ? {}
        : { game_versions: JSON.stringify([gameVersion]) }),
    });
    const versions = (await this.get(
      `project/${encodeURIComponent(projectId)}/version?${params}`,
    )) as Version[];
    if (!Array.isArray(versions) || versions.length > 2000)
      throw new ConflictException('MC_EXTENSION_CATALOG_UNAVAILABLE');
    return versions
      .filter(
        (row) =>
          row &&
          identifier.test(row.id) &&
          row.project_id === projectId &&
          !['client_only', 'singleplayer_only'].includes(
            row.environment ?? '',
          ) &&
          Array.isArray(row.game_versions) &&
          Array.isArray(row.loaders) &&
          (['velocity', 'bungeecord'].includes(engine) ||
            row.game_versions.includes(gameVersion)) &&
          row.loaders.some((loader) =>
            extensionLoaders(engine).includes(loader),
          ),
      )
      .slice(0, 100)
      .map((row) => ({
        id: row.id,
        name: String(row.name ?? row.version_number ?? row.id).slice(0, 180),
        version: String(row.version_number ?? row.id).slice(0, 100),
        channel:
          row.version_type === 'beta' || row.version_type === 'alpha'
            ? row.version_type
            : 'release',
        publishedAt:
          typeof row.date_published === 'string' ? row.date_published : '',
        gameVersions: row.game_versions,
        loaders: row.loaders,
      }));
  }
  async resolve(
    projectId: string,
    engine: string,
    gameVersion: string,
    engineVersion?: string | null,
    requestedVersion?: string,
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
        ...(['velocity', 'bungeecord'].includes(engine)
          ? {}
          : { game_versions: JSON.stringify([gameVersion]) }),
      });
      const versions = (await this.get(
        `project/${encodeURIComponent(id)}/version?${params}`,
      )) as Version[];
      if (
        !Array.isArray(versions) ||
        !versions.length ||
        versions.length > 2000
      )
        throw new ConflictException('MC_EXTENSION_INCOMPATIBLE');
      return (
        versions.find((version) => version?.version_type === 'release') ??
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
      if (
        version.dependencies !== undefined &&
        (!Array.isArray(version.dependencies) ||
          version.dependencies.length > 256)
      )
        throw new ConflictException('MC_EXTENSION_DEPENDENCY_LIMIT');
      for (const dependency of version.dependencies ?? []) {
        if (
          !dependency ||
          (dependency.project_id && !identifier.test(dependency.project_id)) ||
          (dependency.version_id && !identifier.test(dependency.version_id))
        )
          throw new ConflictException('MC_EXTENSION_DEPENDENCY_UNRESOLVED');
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
        if (
          !next ||
          (dependency.version_id && next.id !== dependency.version_id) ||
          (dependency.project_id && next.project_id !== dependency.project_id)
        )
          throw new ConflictException('MC_EXTENSION_DEPENDENCY_UNRESOLVED');
        await visit(next, depth + 1);
      }
      visiting.delete(file.projectId);
      files.set(file.projectId, file);
    };
    if (requestedVersion !== undefined && !identifier.test(requestedVersion))
      throw new BadRequestException('MC_INVALID_REQUEST');
    const root = requestedVersion
      ? ((await this.get(
          `version/${encodeURIComponent(requestedVersion)}`,
        )) as Version)
      : await latest(projectId);
    if (
      !root ||
      !identifier.test(root.id) ||
      root.project_id !== projectId ||
      (requestedVersion && root.id !== requestedVersion) ||
      !Array.isArray(root.game_versions) ||
      !Array.isArray(root.loaders) ||
      !root.game_versions.includes(gameVersion) ||
      !root.loaders.some((loader) =>
        extensionLoaders(engine).includes(loader),
      ) ||
      ['client_only', 'singleplayer_only'].includes(root.environment ?? '')
    )
      throw new ConflictException('MC_EXTENSION_INCOMPATIBLE');
    const primary = Array.isArray(root.files)
      ? (root.files.find((file) => file?.primary) ?? root.files[0])
      : undefined;
    if (
      typeof primary?.filename === 'string' &&
      primary.filename.endsWith('.mrpack')
    ) {
      const data = await fetchModrinthPack(
        primary.url,
        primary.size,
        primary.hashes?.sha512 ?? '',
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
