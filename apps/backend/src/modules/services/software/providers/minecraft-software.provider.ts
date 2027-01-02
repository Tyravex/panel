import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { object, softwareError, version } from '../software-errors';

import type { MinecraftSoftwareArtifact } from '@shared/types';
import { MinecraftLoaderProvider } from './minecraft-loader.provider';
import { QuiltSoftwareProvider } from './quilt-software.provider';
import { CanvasSoftwareProvider } from './canvas-software.provider';
import { ArclightSoftwareProvider } from './arclight-software.provider';
import { SpongeVanillaSoftwareProvider } from './spongevanilla-software.provider';
export type SoftwareArtifact = MinecraftSoftwareArtifact;
@Injectable()
export class MinecraftSoftwareProvider {
  constructor(private readonly remote: RemoteJsonService) {}
  async versions(engine: string): Promise<string[]> {
    if (engine === 'spongevanilla')
      return new SpongeVanillaSoftwareProvider().versions();
    if (engine === 'arclight') return new ArclightSoftwareProvider().versions();
    if (engine === 'canvas')
      return new CanvasSoftwareProvider(this.remote).versions();
    if (engine === 'quilt')
      return new QuiltSoftwareProvider(this.remote).versions();
    if (engine === 'spigot') {
      const manifest = await this.remote.getJson(
        'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',
      );
      return object(manifest) && Array.isArray(manifest.versions)
        ? manifest.versions.flatMap((row) =>
            object(row) && row.type === 'release' && version(row.id)
              ? [row.id]
              : [],
          )
        : [];
    }
    if (!['paper', 'folia', 'fabric'].includes(engine))
      return new MinecraftLoaderProvider(this.remote).versions(engine);
    const data = await this.remote.getJson(
      ['paper', 'folia'].includes(engine)
        ? `https://fill.papermc.io/v3/projects/${engine}`
        : 'https://meta.fabricmc.net/v2/versions/game',
    );
    const entries: unknown[] =
      ['paper', 'folia'].includes(engine) &&
      object(data) &&
      object(data.versions)
        ? Object.values(data.versions).flatMap((value) =>
            Array.isArray(value) ? (value as unknown[]) : [],
          )
        : Array.isArray(data)
          ? (data as unknown[]).flatMap((row) =>
              object(row) && typeof row.version === 'string'
                ? [row.version]
                : [],
            )
          : [];
    if (!entries.length || entries.length > 5000)
      throw new ServiceUnavailableException('SOFTWARE_PROVIDER_INVALID');
    return [
      ...new Set(
        entries.filter(
          (value): value is string =>
            typeof value === 'string' && version(value),
        ),
      ),
    ];
  }
  async resolve(
    engine: string,
    game: string,
    requested?: string,
  ): Promise<SoftwareArtifact | null> {
    if (!version(game) || (requested && !version(requested)))
      softwareError('SOFTWARE_VERSION_INVALID');
    if (engine === 'vanilla') return null;
    if (engine === 'spongevanilla')
      return new SpongeVanillaSoftwareProvider().resolve(game, requested);
    if (engine === 'arclight')
      return new ArclightSoftwareProvider().resolve(game, requested);
    if (engine === 'canvas')
      return new CanvasSoftwareProvider(this.remote).resolve(game, requested);
    if (engine === 'quilt')
      return new QuiltSoftwareProvider(this.remote).resolve(game, requested);
    if (engine === 'paper' || engine === 'folia') {
      const builds = await this.remote.getJson(
        `https://fill.papermc.io/v3/projects/${engine}/versions/${encodeURIComponent(game)}/builds`,
      );
      if (!Array.isArray(builds) || builds.length > 5000)
        throw new ServiceUnavailableException('SOFTWARE_PROVIDER_INVALID');
      const build: unknown = (builds as unknown[]).find(
        (row) =>
          object(row) &&
          typeof row.id === 'number' &&
          Number.isSafeInteger(row.id) &&
          row.id > 0 &&
          row.channel === 'STABLE' &&
          (!requested || String(row.id) === requested),
      );
      const download =
        object(build) && object(build.downloads)
          ? build.downloads['server:default']
          : null;
      if (
        !object(build) ||
        !object(download) ||
        !object(download.checksums) ||
        typeof download.checksums.sha256 !== 'string' ||
        !/^[a-f0-9]{64}$/.test(download.checksums.sha256) ||
        !Number.isSafeInteger(download.size) ||
        Number(download.size) < 1 ||
        Number(download.size) > 512 * 1048576 ||
        typeof download.url !== 'string' ||
        !download.url.startsWith(
          `https://fill-data.papermc.io/v1/objects/${download.checksums.sha256}/`,
        )
      )
        softwareError('SOFTWARE_VERSION_UNAVAILABLE');
      return {
        engine,
        ...(engine === 'folia' ? { gameVersion: game } : {}),
        version: String(build.id),
        url: download.url,
        sha256: download.checksums.sha256,
        bytes: Number(download.size),
      };
    }
    if (engine === 'fabric') {
      const [loaders, installers] = await Promise.all([
        this.remote.getJson(
          `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(game)}`,
        ),
        this.remote.getJson('https://meta.fabricmc.net/v2/versions/installer'),
      ]);
      const row: unknown = Array.isArray(loaders)
        ? (loaders as unknown[]).find(
            (r) =>
              object(r) &&
              object(r.loader) &&
              r.loader.stable === true &&
              (!requested || r.loader.version === requested),
          )
        : null;
      const installer: unknown = Array.isArray(installers)
        ? (installers as unknown[]).find((r) => object(r) && r.stable === true)
        : null;
      const loader =
        object(row) && object(row.loader) ? row.loader.version : null;
      if (!version(loader) || !object(installer) || !version(installer.version))
        softwareError('SOFTWARE_VERSION_UNAVAILABLE');
      return {
        engine: 'fabric',
        version: loader,
        loader,
        installer: installer.version,
        url: `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(game)}/${encodeURIComponent(loader)}/${encodeURIComponent(installer.version)}/server/jar`,
      };
    }
    return new MinecraftLoaderProvider(this.remote).resolve(
      engine,
      game,
      requested,
    );
  }
}
