import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import type { MinecraftSoftwareArtifact } from '@shared/types';
import { object, softwareError, version } from '../software-errors';
import { fingerprintMinecraftArtifact } from './official-minecraft-artifact';

const neoUrl =
  'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge';
const forgeUrl =
  'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json';
const compare = (a: string, b: string) =>
  b.localeCompare(a, 'en', { numeric: true });

export class MinecraftLoaderProvider {
  constructor(private readonly remote: RemoteJsonService) {}
  async versions(engine: string): Promise<string[]> {
    if (engine === 'purpur') {
      const data = await this.remote.getJson(
        'https://api.purpurmc.org/v2/purpur',
      );
      return object(data) && Array.isArray(data.versions)
        ? data.versions.filter(version)
        : [];
    }
    if (engine === 'forge') {
      const data = await this.remote.getJson(forgeUrl);
      return object(data) && object(data.promos)
        ? [
            ...new Set(
              Object.entries(data.promos)
                .filter(
                  ([, loader]) =>
                    typeof loader === 'string' &&
                    Number(loader.split('.')[0]) >= 37,
                )
                .map(([key]) => key.replace(/-(latest|recommended)$/, ''))
                .filter(version),
            ),
          ]
        : [];
    }
    if (engine === 'neoforge')
      return [
        ...new Set(
          (await this.neoVersions()).map((loader) => this.neoGame(loader)),
        ),
      ];
    // BuildTools supports official release versions; resolution verifies each chosen revision.
    if (engine === 'spigot') return [];
    softwareError('SOFTWARE_ENGINE_UNSUPPORTED');
  }
  private neoGame(loader: string): string {
    const parts = loader.split('.');
    if (Number(parts[0]) >= 26 && parts.length === 4)
      return `${parts[0]}.${parts[1]}${parts[2] === '0' ? '' : '.' + parts[2]}`;
    const [minor, patch] = parts;
    return `1.${minor}${patch === '0' ? '' : '.' + patch}`;
  }
  private async neoVersions(): Promise<string[]> {
    const data = await this.remote.getJson(neoUrl);
    if (
      !object(data) ||
      !Array.isArray(data.versions) ||
      data.versions.length > 20000
    )
      softwareError('SOFTWARE_PROVIDER_INVALID');
    return data.versions
      .filter(
        (v): v is string =>
          typeof v === 'string' && /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(v),
      )
      .sort(compare);
  }
  async resolve(
    engine: string,
    game: string,
    requested?: string,
  ): Promise<MinecraftSoftwareArtifact> {
    let url: string;
    let selected: string;
    if (engine === 'purpur') {
      if (requested && !/^\d+$/.test(requested))
        softwareError('SOFTWARE_VERSION_INVALID');
      const data = await this.remote.getJson(
        `https://api.purpurmc.org/v2/purpur/${game}/${requested ?? 'latest'}`,
      );
      if (
        !object(data) ||
        data.version !== game ||
        data.result !== 'SUCCESS' ||
        typeof data.build !== 'string' ||
        !/^\d+$/.test(data.build)
      )
        softwareError('SOFTWARE_VERSION_UNAVAILABLE');
      selected = data.build;
      url = `https://api.purpurmc.org/v2/purpur/${game}/${selected}/download`;
    } else if (engine === 'forge') {
      const data = await this.remote.getJson(forgeUrl);
      const promos = object(data) && object(data.promos) ? data.promos : {};
      const promoted: unknown =
        promos[`${game}-recommended`] ?? promos[`${game}-latest`];
      selected = requested ?? (typeof promoted === 'string' ? promoted : '');
      // The managed argument-file launcher is supported by Forge 1.17 and newer.
      if (!version(selected) || Number(selected.split('.')[0]) < 37)
        softwareError('SOFTWARE_VERSION_UNAVAILABLE');
      url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${game}-${selected}/forge-${game}-${selected}-installer.jar`;
    } else if (engine === 'neoforge') {
      const candidates = (await this.neoVersions()).filter(
        (loader) => this.neoGame(loader) === game,
      );
      selected = requested ?? candidates[0];
      if (!selected || !candidates.includes(selected))
        softwareError('SOFTWARE_VERSION_UNAVAILABLE');
      url = `https://maven.neoforged.net/releases/net/neoforged/neoforge/${selected}/neoforge-${selected}-installer.jar`;
    } else if (engine === 'spigot') {
      const revision = await this.remote.getJson(
        `https://hub.spigotmc.org/versions/${game}.json`,
      );
      if (
        !object(revision) ||
        !object(revision.refs) ||
        !Object.values(revision.refs).every(
          (v) => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v),
        )
      )
        softwareError('SOFTWARE_VERSION_UNAVAILABLE');
      const release = await this.remote.getJson(
        `https://api.github.com/repos/SpigotMC/BuildTools/releases/${requested ? 'tags/build/' + requested : 'latest'}`,
      );
      if (
        !object(release) ||
        typeof release.tag_name !== 'string' ||
        !/^build\/b\d+$/.test(release.tag_name) ||
        !Array.isArray(release.assets)
      )
        softwareError('SOFTWARE_PROVIDER_INVALID');
      const asset: unknown = release.assets.find(
        (a) => object(a) && a.name === 'BuildTools.jar',
      );
      if (
        !object(asset) ||
        typeof asset.digest !== 'string' ||
        !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
        !Number.isSafeInteger(asset.size)
      )
        softwareError('SOFTWARE_PROVIDER_INVALID');
      selected = release.tag_name.substring(6);
      return {
        engine: 'spigot',
        version: selected,
        gameVersion: game,
        url: `https://github.com/SpigotMC/BuildTools/releases/download/build/${selected}/BuildTools.jar`,
        sha256: asset.digest.substring(7),
        bytes: Number(asset.size),
      };
    } else softwareError('SOFTWARE_ENGINE_UNSUPPORTED');
    return {
      engine: engine as MinecraftSoftwareArtifact['engine'],
      version: selected,
      gameVersion: game,
      url,
      ...(await fingerprintMinecraftArtifact(url)),
    };
  }
}
