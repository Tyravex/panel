import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  isMinecraftProxyArtifact,
  type MinecraftProxyArtifact,
  type MinecraftProxyEngine,
} from '@shared/types';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { object } from '../../software/software-errors';

@Injectable()
export class MinecraftProxyProvider {
  constructor(private readonly remote: RemoteJsonService) {}
  async versions(engine: MinecraftProxyEngine): Promise<string[]> {
    const data = await this.remote.getJson(
      engine === 'velocity'
        ? 'https://fill.papermc.io/v3/projects/velocity'
        : 'https://api.github.com/repos/SpigotMC/BungeeCord/releases?per_page=30',
    );
    const values: unknown[] =
      engine === 'velocity' && object(data) && object(data.versions)
        ? Object.values(data.versions).flatMap((value) =>
            Array.isArray(value) ? (value as unknown[]) : [],
          )
        : Array.isArray(data)
          ? data.flatMap((row) =>
              object(row) &&
              row.draft === false &&
              row.prerelease === false &&
              typeof row.tag_name === 'string'
                ? [row.tag_name.replace(/^build\//, '')]
                : [],
            )
          : [];
    const versions = [
      ...new Set(
        values.filter(
          (value): value is string =>
            typeof value === 'string' &&
            (engine === 'velocity'
              ? /^\d+\.\d+\.\d+$/.test(value)
              : /^b\d+$/.test(value)),
        ),
      ),
    ];
    if (!versions.length || versions.length > 500)
      throw new ServiceUnavailableException('PROXY_PROVIDER_UNAVAILABLE');
    return versions.sort((a, b) =>
      engine === 'velocity'
        ? b.localeCompare(a, undefined, { numeric: true })
        : Number(b.slice(1)) - Number(a.slice(1)),
    );
  }
  async resolve(
    engine: MinecraftProxyEngine,
    version: string,
    build?: string,
  ): Promise<MinecraftProxyArtifact> {
    if (
      !(await this.versions(engine)).includes(version) ||
      (build !== undefined && !/^\d{1,8}$/.test(build))
    )
      throw new ServiceUnavailableException('PROXY_VERSION_UNAVAILABLE');
    let artifact: unknown;
    if (engine === 'velocity') {
      const rows = await this.remote.getJson(
        `https://fill.papermc.io/v3/projects/velocity/versions/${version}/builds`,
      );
      const row: unknown = Array.isArray(rows)
        ? (rows as unknown[]).find(
            (r) =>
              object(r) &&
              Number.isSafeInteger(r.id) &&
              ['STABLE', 'RECOMMENDED'].includes(String(r.channel)) &&
              (!build || String(r.id) === build),
          )
        : null;
      const file =
        object(row) && object(row.downloads)
          ? row.downloads['server:default']
          : null;
      artifact =
        object(row) &&
        typeof row.id === 'number' &&
        object(file) &&
        object(file.checksums)
          ? {
              engine,
              version: `${version}-${row.id}`,
              url: file.url,
              sha256: file.checksums.sha256,
              bytes: file.size,
            }
          : null;
    } else {
      const row = await this.remote.getJson(
        `https://api.github.com/repos/SpigotMC/BungeeCord/releases/tags/build%2F${version}`,
      );
      const file: unknown =
        object(row) &&
        row.draft === false &&
        row.prerelease === false &&
        Array.isArray(row.assets)
          ? (row.assets as unknown[]).find(
              (a) => object(a) && a.name === 'BungeeCord.jar',
            )
          : null;
      artifact =
        object(file) && typeof file.digest === 'string'
          ? {
              engine,
              version,
              url: file.browser_download_url,
              sha256: file.digest.replace(/^sha256:/, ''),
              bytes: file.size,
            }
          : null;
    }
    if (!isMinecraftProxyArtifact(artifact))
      throw new ServiceUnavailableException('PROXY_VERSION_UNAVAILABLE');
    return artifact;
  }
}
