import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  MinecraftVersion,
  MinecraftVersionChannel,
  MinecraftVersionPolicy,
  MinecraftServerArtifact,
} from '@shared/types';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import {
  filterMinecraftVersions,
  MINECRAFT_CHANNELS,
} from './minecraft-version-policy';

const INDEX_URL =
  'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const CACHE_MS = 5 * 60 * 1000;
type VersionEntry = MinecraftVersion & { metadataUrl: string };
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** Only official metadata is trusted; no user-supplied download URL reaches the agent. */
@Injectable()
export class MinecraftVersionsService {
  private cached?: { expiresAt: number; versions: VersionEntry[] };
  private pending?: Promise<VersionEntry[]>;

  constructor(private readonly remote: RemoteJsonService) {}

  async list(policy: MinecraftVersionPolicy): Promise<MinecraftVersion[]> {
    return filterMinecraftVersions(await this.index(), policy).map(
      ({ id, channel, releasedAt }) => ({ id, channel, releasedAt }),
    );
  }

  async resolve(
    version: string,
    policy: MinecraftVersionPolicy,
  ): Promise<MinecraftServerArtifact> {
    const entries = await this.index();
    if (
      !filterMinecraftVersions(entries, policy).some(
        (entry) => entry.id === version,
      )
    )
      throw new BadRequestException(
        'Minecraft version is not allowed by this Egg',
      );
    const entry = entries.find((candidate) => candidate.id === version)!;
    const metadata = await this.remote.getJson(entry.metadataUrl);
    if (
      !record(metadata) ||
      metadata.id !== version ||
      !record(metadata.downloads) ||
      !record(metadata.downloads.server)
    )
      throw new BadRequestException(
        'This Minecraft version has no official server download',
      );
    const server = metadata.downloads.server;
    if (
      typeof server.sha1 !== 'string' ||
      !/^[a-f0-9]{40}$/.test(server.sha1) ||
      typeof server.url !== 'string' ||
      server.url !==
        `https://piston-data.mojang.com/v1/objects/${server.sha1}/server.jar` ||
      !Number.isSafeInteger(server.size) ||
      Number(server.size) < 1 ||
      Number(server.size) > 512 * 1024 * 1024
    )
      throw new ServiceUnavailableException(
        'Invalid official Minecraft server metadata',
      );
    // Mojang metadata predating the Java version field targets Java 8.
    const javaMajor = record(metadata.javaVersion)
      ? metadata.javaVersion.majorVersion
      : 8;
    if (
      !Number.isSafeInteger(javaMajor) ||
      ![8, 16, 17, 21, 25].includes(Number(javaMajor))
    )
      throw new BadRequestException(
        'This Minecraft release requires an unsupported Java runtime',
      );
    return {
      version,
      url: server.url,
      sha1: server.sha1,
      bytes: Number(server.size),
      javaMajor: Number(javaMajor),
    };
  }

  private async index(): Promise<VersionEntry[]> {
    if (this.cached && this.cached.expiresAt > Date.now())
      return this.cached.versions;
    if (!this.pending)
      this.pending = this.loadIndex().finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  private async loadIndex(): Promise<VersionEntry[]> {
    const raw = await this.remote.getJson(INDEX_URL);
    if (
      !record(raw) ||
      !Array.isArray(raw.versions) ||
      raw.versions.length > 5000
    )
      throw new ServiceUnavailableException(
        'Invalid official Minecraft version index',
      );
    const seen = new Set<string>();
    const versions = raw.versions.map((entry): VersionEntry => {
      if (
        !record(entry) ||
        typeof entry.id !== 'string' ||
        !/^[A-Za-z0-9_.+ -]{1,100}$/.test(entry.id) ||
        seen.has(entry.id) ||
        !MINECRAFT_CHANNELS.includes(entry.type as MinecraftVersionChannel) ||
        typeof entry.url !== 'string' ||
        !/^https:\/\/piston-meta\.mojang\.com\/v1\/packages\/[a-f0-9]{40}\/[A-Za-z0-9_.+%-]+\.json$/.test(
          entry.url,
        ) ||
        typeof entry.releaseTime !== 'string' ||
        Number.isNaN(Date.parse(entry.releaseTime))
      )
        throw new ServiceUnavailableException(
          'Invalid official Minecraft version entry',
        );
      seen.add(entry.id);
      return {
        id: entry.id,
        channel: entry.type as MinecraftVersionChannel,
        releasedAt: entry.releaseTime,
        metadataUrl: entry.url,
      };
    });
    this.cached = { expiresAt: Date.now() + CACHE_MS, versions };
    return versions;
  }
}
