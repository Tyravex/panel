import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import type { MinecraftSoftwareArtifact } from '@shared/types';
import { object, softwareError, version } from '../software-errors';

const meta = 'https://meta.quiltmc.org/v3/versions';
const stable = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 80 &&
  /^\d+\.\d+\.\d+$/.test(value);
const descending = (a: string, b: string) =>
  b.localeCompare(a, 'en', { numeric: true });

/** Resolve only official, stable loader/installer coordinates; Eggs never supply URLs. */
export class QuiltSoftwareProvider {
  constructor(private readonly remote: RemoteJsonService) {}

  async versions(): Promise<string[]> {
    const data = await this.remote.getJson(`${meta}/game`);
    if (!Array.isArray(data) || data.length > 5000)
      softwareError('SOFTWARE_PROVIDER_INVALID');
    return data.flatMap((row: unknown) =>
      object(row) && version(row.version) ? [row.version] : [],
    );
  }

  async resolve(
    game: string,
    requested?: string,
  ): Promise<MinecraftSoftwareArtifact> {
    if (!version(game) || (requested !== undefined && !stable(requested)))
      softwareError('SOFTWARE_VERSION_INVALID');
    const [loaders, installers] = await Promise.all([
      this.remote.getJson(`${meta}/loader/${game}`),
      this.remote.getJson(`${meta}/installer`),
    ]);
    if (
      !Array.isArray(loaders) ||
      !Array.isArray(installers) ||
      loaders.length > 5000 ||
      installers.length > 1000
    )
      softwareError('SOFTWARE_PROVIDER_INVALID');
    // Quilt's metadata is not ordered newest-first and contains old beta loaders.
    const available = loaders
      .flatMap((row: unknown) =>
        object(row) && object(row.loader) && stable(row.loader.version)
          ? [row.loader.version]
          : [],
      )
      .sort(descending);
    const loader = requested ?? available[0];
    if (!loader || !available.includes(loader))
      softwareError('SOFTWARE_VERSION_UNAVAILABLE');
    const releases = installers
      .filter((row: unknown) => object(row) && stable(row.version))
      .sort((a: unknown, b: unknown) =>
        descending(
          String((a as Record<string, unknown>).version),
          String((b as Record<string, unknown>).version),
        ),
      );
    const installer: unknown = releases[0];
    if (
      !object(installer) ||
      !stable(installer.version) ||
      !object(installer.hashes) ||
      typeof installer.hashes.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(installer.hashes.sha256) ||
      !Number.isSafeInteger(installer.file_size) ||
      Number(installer.file_size) < 1 ||
      Number(installer.file_size) > 32 * 1048576
    )
      softwareError('SOFTWARE_PROVIDER_INVALID');
    const url = `https://maven.quiltmc.org/repository/release/org/quiltmc/quilt-installer/${installer.version}/quilt-installer-${installer.version}.jar`;
    if (installer.url !== url) softwareError('SOFTWARE_PROVIDER_INVALID');
    return {
      engine: 'quilt',
      version: loader,
      loader,
      installer: installer.version,
      gameVersion: game,
      url,
      sha256: installer.hashes.sha256,
      bytes: Number(installer.file_size),
    };
  }
}
