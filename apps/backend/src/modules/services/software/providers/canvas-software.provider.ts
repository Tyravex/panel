import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import type { MinecraftSoftwareArtifact } from '@shared/types';
import { object, softwareError } from '../software-errors';
import { fingerprintMinecraftArtifact } from './official-minecraft-artifact';

interface CanvasBuild {
  buildNumber: number;
  channelVersion: string;
  downloadUrl: string;
}

/** Official metadata selects a stable build; its exact HTTPS bytes are pinned before dispatch. */
export class CanvasSoftwareProvider {
  constructor(private readonly remote: RemoteJsonService) {}

  private async builds(): Promise<CanvasBuild[]> {
    const data = await this.remote.getJson(
      'https://canvasmc.io/api/v2/builds/all?project=canvas',
    );
    if (
      !object(data) ||
      !Array.isArray(data.builds) ||
      data.builds.length > 5000
    )
      softwareError('SOFTWARE_PROVIDER_INVALID');
    const builds: CanvasBuild[] = [];
    for (const row of data.builds) {
      if (
        !object(row) ||
        row.result !== 'SUCCESS' ||
        row.isExperimental !== false ||
        typeof row.channelVersion !== 'string' ||
        !/^26\.[1-9]\d*(?:\.\d+)?$/.test(row.channelVersion)
      )
        continue;
      if (
        !Number.isSafeInteger(row.buildNumber) ||
        Number(row.buildNumber) < 1 ||
        Number(row.buildNumber) > 999999999 ||
        typeof row.downloadUrl !== 'string'
      )
        softwareError('SOFTWARE_PROVIDER_INVALID');
      const buildNumber = Number(row.buildNumber);
      const expected = `https://jenkins.canvasmc.io/job/Canvas/${buildNumber}/artifact/canvas-server/build/libs/canvas-build.${buildNumber}.jar`;
      // Do not turn a compromised metadata response into an arbitrary download or redirect.
      if (row.downloadUrl !== expected)
        softwareError('SOFTWARE_PROVIDER_INVALID');
      builds.push({
        buildNumber,
        channelVersion: row.channelVersion,
        downloadUrl: expected,
      });
    }
    return builds.sort((a, b) => b.buildNumber - a.buildNumber);
  }

  async versions(): Promise<string[]> {
    return [...new Set((await this.builds()).map((row) => row.channelVersion))];
  }

  async resolve(
    game: string,
    requested?: string,
  ): Promise<MinecraftSoftwareArtifact> {
    if (
      !/^26\.[1-9]\d*(?:\.\d+)?$/.test(game) ||
      (requested !== undefined && !/^[1-9]\d{0,8}$/.test(requested))
    )
      softwareError('SOFTWARE_VERSION_INVALID');
    const row = (await this.builds()).find(
      (value) =>
        value.channelVersion === game &&
        (requested === undefined || String(value.buildNumber) === requested),
    );
    if (!row) softwareError('SOFTWARE_VERSION_UNAVAILABLE');
    return {
      engine: 'canvas',
      version: String(row.buildNumber),
      gameVersion: game,
      url: row.downloadUrl,
      ...(await fingerprintMinecraftArtifact(row.downloadUrl)),
    };
  }
}
